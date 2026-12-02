import { Platform } from 'react-native';
import { ApiError } from '@azadmove/api-client';
import type { FareBreakdown } from '@azadmove/app-core';
import type { Language, LatLng, RoutePlan, VerificationStatus } from '@azadmove/shared';
import { api, client } from '@/lib/api';
import { REQUIRED_DOCS, type EarningsEntry } from '@/driver/logic/rules';
import {
  ServiceError,
  type DriverProfile,
  type DriverService,
  type DriverTrip,
  type Offer,
  type PaymentMethod,
  type PaymentStatus,
  type RideRequest,
  type Stop,
  type TripStatus,
  type Vehicle,
} from './types';

/**
 * REAL IMPLEMENTATION (Phase 9): the AZAD MOVE server over HTTP + Socket.IO.
 * Ride requests come from real passengers, chosen for this driver by the
 * server's nearest-driver matching; fares are the admin's; documents are
 * uploaded to private storage and reviewed by a verifier in the admin centre.
 */

// ------------------------------------------------------------------ server shapes

export interface ServerUser {
  id: string;
  name: string;
  phone: string;
  language: Language;
  rating: number | null;
  ratingCount: number;
  driver: {
    id: string;
    cnic: string;
    verificationStatus: VerificationStatus;
    rejectionReason: string | null;
    vehicle: Vehicle;
    documents: { kind: string; status: string }[];
  } | null;
}
interface TripView {
  id: string;
  status: TripStatus | 'searching' | 'no_driver';
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  fareEstimate: FareBreakdown;
  fareFinal: number | null;
  driver: {
    id?: string;
    position: (LatLng & { heading?: number; at: number | null }) | null;
  } | null;
  passenger?: { name: string; phone?: string; rating: number | null };
  cancelledBy: 'driver' | 'passenger' | null;
  bookingMode?: 'fixed' | 'offers';
  agreedFare?: number | null;
  comment?: string;
  paymentMethod?: PaymentMethod;
  payment?: { id: string; method: PaymentMethod; status: PaymentStatus; amount: number } | null;
}
interface OfferEvent {
  tripId: string;
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  approach: RoutePlan | null;
  fare: FareBreakdown;
  passenger: { name: string; rating: number | null };
  expiresAt: number;
  seconds: number;
  comment?: string;
  paymentMethod?: PaymentMethod;
}
interface RequestView {
  tripId: string;
  category: RideRequest['category'];
  pickup: Stop;
  dropoff: Stop;
  route: RideRequest['route'];
  approach: RideRequest['approach'];
  offeredFare: number;
  recommended: number | null;
  counter: { min: number; max: number };
  comment: string;
  paymentMethod: PaymentMethod;
  passenger: { name: string; rating: number | null };
  isDemo: boolean;
  myBid?: RideRequest['myBid'];
  countersLeft?: number;
}
const toRequest = (r: RequestView): RideRequest => ({
  id: r.tripId,
  category: r.category,
  pickup: r.pickup,
  dropoff: r.dropoff,
  route: r.route,
  approach: r.approach,
  offeredFare: r.offeredFare,
  recommended: r.recommended,
  counter: r.counter,
  comment: r.comment ?? '',
  paymentMethod: r.paymentMethod ?? 'cash',
  passenger: r.passenger,
  isDemo: r.isDemo,
  myBid: r.myBid ?? null,
  countersLeft: r.countersLeft ?? null,
});

// ------------------------------------------------------------------ helpers

function rethrow(e: unknown): never {
  if (e instanceof ApiError) {
    // a blocked account is "inactive" for the online gate; network problems share one code
    const code =
      e.code === 'forbidden' ? 'inactive' : e.status === 0 || e.status === 408 ? 'network' : e.code;
    throw new ServiceError(code, e.message);
  }
  throw e;
}
const call = <T>(p: Promise<T>) => p.catch(rethrow);

/** the driver side of the signed-in account (from /api/me or a session response) */
export function toProfile(u: ServerUser): DriverProfile {
  const d = u.driver;
  if (!d) throw new ServiceError('not_driver', 'This is not a driver account');
  return {
    id: d.id,
    name: u.name,
    phone: u.phone,
    language: u.language,
    cnic: d.cnic,
    vehicle: d.vehicle,
    documents: Object.fromEntries(d.documents.map((x) => [x.kind, x.status])),
    verification: d.verificationStatus,
    rejectionReason: d.rejectionReason,
    active: true, // a blocked account cannot sign in or refresh at all
    rating: u.rating,
    ratingCount: u.ratingCount,
  };
}

/** trips store the admin's `isDemo` flag; screens read `preview` to show "Demo rates" */
const demoFlag = (f: FareBreakdown & { isDemo?: boolean }): FareBreakdown => ({
  ...f,
  preview: f.preview ?? !!f.isDemo,
});

const toOffer = (o: OfferEvent): Offer => ({
  id: o.tripId,
  pickup: o.pickup,
  dropoff: o.dropoff,
  passenger: o.passenger,
  // the server sends the driver's Dijkstra route to the pickup; fall back to a straight line
  approach: o.approach ?? {
    ...o.route,
    distanceKm: 0,
    durationMin: 0,
    path: [o.pickup],
    legs: [],
    via: [],
  },
  route: o.route,
  fare: demoFlag(o.fare),
  expiresAt: o.expiresAt,
  seconds: o.seconds,
  comment: o.comment ?? '',
  paymentMethod: o.paymentMethod ?? 'cash',
});

/** offers this driver has seen, so a trip keeps its approach route */
const offers = new Map<string, Offer>();

function toTrip(t: TripView): DriverTrip {
  const known = offers.get(t.id);
  const offer: Offer = {
    ...(known ?? {
      id: t.id,
      approach: { ...t.route, distanceKm: 0, durationMin: 0, path: [t.pickup], legs: [], via: [] },
      expiresAt: 0,
      seconds: 0,
    }),
    pickup: t.pickup,
    dropoff: t.dropoff,
    route: t.route,
    fare: demoFlag(t.fareEstimate),
    passenger: {
      name: t.passenger?.name ?? known?.passenger.name ?? '',
      rating: t.passenger?.rating ?? null,
      phone: t.passenger?.phone,
    },
    comment: t.comment ?? known?.comment ?? '',
    paymentMethod: t.paymentMethod ?? known?.paymentMethod ?? 'cash',
  };
  const pos = t.driver?.position;
  const status: TripStatus =
    t.status === 'searching' || t.status === 'no_driver' ? 'cancelled' : t.status;
  return {
    id: t.id,
    status,
    offer,
    position:
      pos && pos.at
        ? { lat: pos.lat, lng: pos.lng, heading: pos.heading ?? 0, at: pos.at }
        : undefined,
    finalFare: t.fareFinal ?? undefined,
    cancelledBy: t.cancelledBy ?? undefined,
    bookingMode: t.bookingMode ?? 'fixed',
    agreedFare: t.agreedFare ?? undefined,
    comment: t.comment ?? '',
    paymentMethod: t.paymentMethod ?? 'cash',
    payment: t.payment ?? undefined,
  };
}

function mimeOf(uri: string) {
  const ext = uri.split('?')[0]!.split('.').pop()?.toLowerCase();
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
}

/** a photo picked with expo-image-picker, as a multipart file part */
async function filePart(uri: string, name: string): Promise<Blob> {
  if (Platform.OS === 'web') return (await fetch(uri)).blob(); // browser test build
  // React Native's FormData uploads { uri, name, type } straight from disk
  return {
    uri,
    name: `${name}.${mimeOf(uri).split('/')[1]}`,
    type: mimeOf(uri),
  } as unknown as Blob;
}

// ------------------------------------------------------------------ live location

let lastRest = 0;
/** socket first; REST fallback (e.g. background task while the socket sleeps), at most every 3 s */
function sendLocation(p: LatLng & { heading: number }) {
  const msg = { lat: p.lat, lng: p.lng, heading: Math.max(0, Math.min(360, p.heading)) };
  if (client.emit('driver:location', msg)) return;
  const now = Date.now();
  if (now - lastRest < 3000 || !client.tokens()) return;
  lastRest = now;
  api.post('/api/driver/location', msg).catch(() => {});
}

// ------------------------------------------------------------------ service

export const realDriverService: DriverService = {
  async registrationForm(input) {
    const form = new FormData();
    form.append('cnic', input.cnic);
    form.append('vehicle', JSON.stringify(input.vehicle));
    for (const kind of REQUIRED_DOCS) {
      const uri = input.documents[kind];
      if (!uri) throw new ServiceError('missing_documents', 'Missing documents');
      const part = await filePart(uri, kind);
      if (Platform.OS === 'web')
        form.append(kind, part, `${kind}.${part.type.split('/')[1] || 'jpg'}`);
      else form.append(kind, part);
    }
    return form;
  },

  refreshProfile: () => call(api.get<ServerUser>('/api/me')).then(toProfile),

  updateLanguage: (_session, language) =>
    call(api.patch<ServerUser>('/api/me', { language })).then(toProfile),

  async setOnline(_session, online, at) {
    await call(
      api.post('/api/driver/online', {
        online,
        location: at ? { lat: at.lat, lng: at.lng } : undefined,
      })
    );
  },

  reportLocation: sendLocation,

  onOffer(listener) {
    const offOffer = client.on<OfferEvent>('ride:offer', (o) => {
      const offer = toOffer(o);
      offers.set(offer.id, offer);
      listener(offer);
    });
    const gone = () => listener(null);
    const offExpired = client.on('ride:offerExpired', gone);
    const offWithdrawn = client.on('ride:offerWithdrawn', gone);
    return () => {
      offOffer();
      offExpired();
      offWithdrawn();
    };
  },

  accept: (offerId) =>
    call(api.post<TripView>(`/api/driver/offers/${offerId}/accept`)).then(toTrip),

  decline: (offerId) => call(api.post<void>(`/api/driver/offers/${offerId}/decline`)),

  requests: () =>
    call(api.get<RequestView[]>('/api/driver/requests')).then((l) => l.map(toRequest)),

  onRequests(listener) {
    const offs = [
      client.on<RequestView>('ride:request', (r) =>
        listener({ type: 'request', request: toRequest(r) })
      ),
      client.on<{ tripId: string; offeredFare: number; counter: { min: number; max: number } }>(
        'ride:requestUpdated',
        (u) =>
          listener({
            type: 'updated',
            id: u.tripId,
            offeredFare: u.offeredFare,
            counter: u.counter,
          })
      ),
      client.on<{ tripId: string }>('ride:requestClosed', (c) =>
        listener({ type: 'closed', id: c.tripId })
      ),
      client.on<{ tripId: string; bidId: string }>('ride:bidDeclined', (b) =>
        listener({ type: 'bid', id: b.tripId, bidId: b.bidId, status: 'declined' })
      ),
      client.on<{ tripId: string; bidId: string }>('ride:bidExpired', (b) =>
        listener({ type: 'bid', id: b.tripId, bidId: b.bidId, status: 'expired' })
      ),
    ];
    return () => offs.forEach((off) => off());
  },

  bid: (requestId, amount) =>
    call(
      api.post<{ id: string; amount: number; status: 'open'; expiresAt: number }>(
        `/api/driver/requests/${requestId}/bid`,
        { amount }
      )
    ).then((b) => ({
      id: b.id,
      amount: b.amount,
      status: b.status,
      expiresAt: b.expiresAt,
    })),

  dismiss: (requestId) => call(api.post<void>(`/api/driver/requests/${requestId}/dismiss`)),

  onAssigned(listener) {
    // the passenger accepted this driver's offer: the server sends the new trip
    return client.on<TripView>('trip:update', (t) => {
      if (t.status === 'accepted') listener(toTrip(t));
    });
  },

  /** `trip:update` over the socket; re-read after every reconnect and every 10 s while offline */
  watchTrip(tripId, listener) {
    let closed = false;
    const push = (t: TripView) => !closed && t.id === tripId && listener(toTrip(t));
    const reload = () => {
      api
        .get<TripView>(`/api/driver/trips/${tripId}`)
        .then(push)
        .catch(() => {});
    };
    const off = client.on<TripView>('trip:update', push);
    // the payment's status after the trip comes from the server (cash confirmation or the gateway)
    const offPay = client.on<{
      id: string;
      trip: string;
      method: PaymentMethod;
      status: PaymentStatus;
      amount: number;
    }>('payment:update', (p) => {
      if (p.trip === tripId) reload();
    });
    const offStatus = client.onRealtime((s) => s === 'online' && reload());
    const poll = setInterval(() => client.realtime() !== 'online' && reload(), 10_000);
    reload();
    return () => {
      closed = true;
      off();
      offPay();
      offStatus();
      clearInterval(poll);
    };
  },

  arrived: (tripId) => call(api.post<TripView>(`/api/driver/trips/${tripId}/arrived`)).then(toTrip),

  start: (tripId, pin) =>
    call(
      api.post<TripView>(`/api/driver/trips/${tripId}/start`, { pin: pin.replace(/\s/g, '') })
    ).then(toTrip),

  complete: (tripId) =>
    call(api.post<TripView>(`/api/driver/trips/${tripId}/complete`)).then(toTrip),

  async cancel(tripId, reason) {
    await call(api.post<void>(`/api/driver/trips/${tripId}/cancel`, { reason }));
    return toTrip(await call(api.get<TripView>(`/api/driver/trips/${tripId}`)));
  },

  async cashCollected(tripId) {
    await call(api.post<void>(`/api/driver/trips/${tripId}/cash-collected`)).catch(
      (e: ServiceError) => {
        if (e.code !== 'already_collected') throw e; // pressing twice is fine
      }
    );
  },

  ratePassenger: (tripId, stars) =>
    call(api.post<void>(`/api/driver/trips/${tripId}/rate-passenger`, { stars })),

  async earnings(): Promise<EarningsEntry[]> {
    const r = await call(api.get<{ entries: EarningsEntry[] }>('/api/driver/earnings'));
    return r.entries.map((e) => ({
      id: e.id,
      at: e.at,
      fare: e.fare,
      distanceKm: e.distanceKm,
      from: e.from,
      to: e.to,
    }));
  },

  async resume() {
    const active = await call(api.get<TripView | null>('/api/driver/trips/active'));
    if (active) {
      const trip = toTrip(active);
      // rebuild the approach route with our Dijkstra if the offer was not seen in this run
      if (!offers.has(trip.id) && trip.position && trip.status === 'accepted') {
        const approach = await api
          .post<RoutePlan>('/api/routing/plan', {
            pickup: trip.position,
            dropoff: trip.offer.pickup,
            optimize: 'time',
          })
          .catch(() => null);
        if (approach) offers.set(trip.id, { ...trip.offer, approach });
        return toTrip(active);
      }
      return trip;
    }
    // not on a trip: never stay "online" on the server while the app is not tracking
    await api.post('/api/driver/online', { online: false }).catch(() => {});
    return null;
  },
};

/** for unit tests */
export const _internal = { toTrip, toOffer, toProfile, offers };
