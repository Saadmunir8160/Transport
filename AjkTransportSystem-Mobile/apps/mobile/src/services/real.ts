import { ApiError } from '@azadmove/api-client';
import type { FareBreakdown } from '@azadmove/app-core';
import type { LatLng, RideCategory, RideStatus, RoutePlan } from '@azadmove/shared';
import { api, client } from '@/lib/api';
import { driverService } from '@/driver/services';
import { toProfile, type ServerUser as DriverServerUser } from '@/driver/services/real';
import {
  ServiceError,
  type BookingMode,
  type DriverOffer,
  type PaymentMethod,
  type PaymentStatus,
  type RidePayment,
  type AuthService,
  type Quote,
  type Ride,
  type RideService,
  type Mode,
  type Session,
  type Stop,
  type User,
  type CodeProof,
  type VerificationStart,
} from './types';

/**
 * REAL IMPLEMENTATION: the AJK Transport API (its mobile module under /m) over
 * HTTP + SignalR. Everything shown comes from the server - routes (Dijkstra),
 * fares (admin configured; "demo" when the admin marked them so), drivers
 * (real, verified and matched by the server), live positions (the driver's GPS).
 */

// ------------------------------------------------------------------ server shapes

/** GET /api/me and the user in every session response (both modes) */
type ServerUser = DriverServerUser & { modes?: Mode[] };
interface SessionResponse {
  mode?: Mode;
  accessToken: string;
  refreshToken: string;
  user: ServerUser;
}
interface PaymentView {
  id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  verifiedVia: string | null;
  failureReason: string | null;
}
interface TripView {
  id: string;
  status: RideStatus;
  category: RideCategory;
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  fareEstimate: FareBreakdown;
  fareFinal: number | null;
  pin?: string;
  bookingMode?: BookingMode;
  offeredFare?: number | null;
  offerRange?: { min: number | null; max: number | null };
  agreedFare?: number | null;
  comment?: string;
  paymentMethod?: PaymentMethod;
  payment?: PaymentView | null;
  driver: {
    id: string;
    name: string;
    phone?: string;
    rating: number | null;
    completedTrips?: number;
    vehicle: { make: string; colour: string; plate: string };
    position: (LatLng & { heading?: number; at: number | null }) | null;
  } | null;
  cancelReason: string | null;
  passengerRating: number | null;
  passengerFeedback?: string | null;
  createdAt: number | null;
  completedAt: number | null;
}
interface QuoteResponse {
  id: string;
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  shape: LatLng[] | null;
  options: {
    category: RideCategory;
    seats: number;
    available: boolean;
    fare?: FareBreakdown;
    recommended?: number;
    offer?: { min: number; max: number };
  }[];
  bookingMode?: BookingMode;
  paymentMethods?: PaymentMethod[];
  expiresAt: number;
}
interface BidView {
  id: string;
  tripId: string;
  amount: number;
  kind: 'accept' | 'counter';
  etaMin: number | null;
  approachKm: number | null;
  expiresAt: number;
  driver: DriverOffer['driver'];
}
const toOffer = (b: BidView): DriverOffer => ({
  id: b.id,
  rideId: b.tripId,
  amount: b.amount,
  kind: b.kind,
  etaMin: b.etaMin,
  approachKm: b.approachKm,
  expiresAt: b.expiresAt,
  driver: b.driver,
});
const toPayment = (p: PaymentView): RidePayment => ({
  id: p.id,
  amount: p.amount,
  method: p.method,
  status: p.status,
  verifiedVia: p.verifiedVia,
  failureReason: p.failureReason,
});

// ------------------------------------------------------------------ helpers

/** server errors → the codes screens already understand */
function rethrow(e: unknown): never {
  if (e instanceof ApiError) {
    const code =
      e.code === 'forbidden' ? 'blocked' : e.status === 0 || e.status === 408 ? 'network' : e.code;
    throw new ServiceError(code, e.message);
  }
  throw e;
}
export const call = <T>(p: Promise<T>) => p.catch(rethrow);

const toUser = (u: ServerUser): User => ({
  id: u.id,
  name: u.name,
  phone: u.phone,
  language: u.language,
});
const toSession = (r: SessionResponse, fallbackMode: Mode = 'passenger'): Session => ({
  user: toUser(r.user),
  mode: r.mode ?? fallbackMode,
  modes: r.user.modes ?? (r.user.driver ? ['passenger', 'driver'] : ['passenger']),
  driver: r.user.driver ? toProfile(r.user) : null,
  token: r.accessToken,
  refreshToken: r.refreshToken,
});

/** trips store the admin's `isDemo` flag; screens read `preview` to show "Demo rates" */
const demoFlag = (f: FareBreakdown & { isDemo?: boolean }): FareBreakdown => ({
  ...f,
  preview: f.preview ?? !!f.isDemo,
});

export function toRide(t: TripView): Ride {
  const pos = t.driver?.position;
  return {
    id: t.id,
    status: t.status,
    category: t.category,
    pickup: t.pickup,
    dropoff: t.dropoff,
    route: t.route,
    estimatedFare: demoFlag(t.fareEstimate),
    finalFare: t.fareFinal ?? undefined,
    pin: t.pin,
    driver: t.driver
      ? {
          id: t.driver.id,
          name: t.driver.name,
          phone: t.driver.phone,
          rating: t.driver.rating,
          completedTrips: t.driver.completedTrips,
          vehicle: {
            model: t.driver.vehicle.make,
            colour: t.driver.vehicle.colour,
            plate: t.driver.vehicle.plate,
          },
        }
      : undefined,
    bookingMode: t.bookingMode ?? 'fixed',
    offeredFare: t.offeredFare ?? undefined,
    offerRange:
      t.offerRange?.min !== null && t.offerRange?.min !== undefined && t.offerRange.max !== null
        ? { min: t.offerRange.min, max: t.offerRange.max! }
        : undefined,
    agreedFare: t.agreedFare ?? undefined,
    comment: t.comment ?? '',
    paymentMethod: t.paymentMethod ?? 'cash',
    payment: t.payment ? toPayment(t.payment) : undefined,
    driverPosition:
      pos && pos.at
        ? { lat: pos.lat, lng: pos.lng, heading: pos.heading ?? 0, at: pos.at }
        : undefined,
    createdAt: t.createdAt ?? Date.now(),
    endedAt: t.completedAt ?? undefined,
    cancelReason: t.cancelReason ?? undefined,
    rating: t.passengerRating ?? undefined,
    feedback: t.passengerFeedback ?? undefined,
  };
}

// ------------------------------------------------------------------ email verification

interface StartResponse {
  verificationId: string;
  sentTo?: string;
  devCode?: string | null;
}

/** The server emailed a 6-digit code (devCode: development server only). */
const toStart = (r: StartResponse): VerificationStart => ({
  verificationId: r.verificationId,
  method: 'email',
  sentTo: r.sentTo,
  previewCode: r.devCode ?? undefined,
});

const proofFor = (p: CodeProof) => ({ code: p.code });

// ------------------------------------------------------------------ auth

export const realAuth: AuthService = {
  signIn: (identifier, password, mode) =>
    call(api.post<SessionResponse>('/api/auth/login', { identifier, password, mode })).then((r) =>
      toSession(r, mode)
    ),

  switchMode: (session, mode) =>
    call(
      api.post<SessionResponse>('/api/auth/mode', { refreshToken: session.refreshToken, mode })
    ).then((r) => toSession(r, mode)),

  async becomeDriver(input) {
    const form = await driverService.registrationForm(input);
    return toSession(await call(api.postForm<SessionResponse>('/api/me/driver', form)), 'driver');
  },

  async refresh(session) {
    const u = await call(api.get<ServerUser>('/api/me'));
    // the tokens may have been renewed meanwhile; keep only the account data from here
    return {
      ...toSession(
        { accessToken: session.token, refreshToken: session.refreshToken, user: u },
        session.mode
      ),
      mode: session.mode,
    };
  },

  startSignUp: async (input) =>
    toStart(await call(api.post<StartResponse>('/api/auth/register/start', input))),

  completeSignUp: async (verificationId, proof) =>
    toSession(
      await call(
        api.post<SessionResponse>('/api/auth/register/complete', {
          verificationId,
          ...proofFor(proof),
        })
      )
    ),

  startReset: async (identifier) =>
    toStart(await call(api.post<StartResponse>('/api/auth/password/start', { identifier }))),

  verifyReset: async (verificationId, proof) =>
    call(
      api.post<{ resetToken: string }>('/api/auth/password/verify', {
        verificationId,
        ...proofFor(proof),
      })
    ),

  completeReset: (resetToken, password) =>
    call(api.post<void>('/api/auth/password/complete', { resetToken, password })),

  updateProfile: (_session, patch) => call(api.patch<ServerUser>('/api/me', patch)).then(toUser),

  async signOut(session) {
    // a driver never stays "online" after leaving
    if (session.mode === 'driver')
      await api.post('/api/driver/online', { online: false }).catch(() => {});
    // revoke on the server so the refresh token cannot be used again
    if (session.refreshToken)
      await api.post('/api/auth/logout', { refreshToken: session.refreshToken }).catch(() => {});
    client.signOut();
  },
};

// ------------------------------------------------------------------ rides

const ETA_EVERY_MS = 20_000;

export const realRides: RideService = {
  async quote(pickup, dropoff, optimize) {
    const q = await call(
      api.post<QuoteResponse>('/api/rides/quote', { pickup, dropoff, optimize })
    );
    const quote: Quote = {
      id: q.id,
      pickup: q.pickup,
      dropoff: q.dropoff,
      route: q.route,
      shape: q.shape,
      // vehicle types without an admin-set fare are not offered (no invented prices)
      options: q.options
        .filter((o) => o.available && o.fare)
        .map((o) => ({
          category: o.category,
          seats: o.seats,
          fare: demoFlag(o.fare!),
          recommended: o.recommended,
          offer: o.offer,
        })),
      bookingMode: q.bookingMode ?? 'fixed',
      paymentMethods: q.paymentMethods?.length ? q.paymentMethods : ['cash'],
      expiresAt: q.expiresAt,
    };
    return quote;
  },

  request: (quote, category, extras, idempotencyKey) =>
    call(
      api.post<TripView>(
        '/api/rides',
        {
          quoteId: quote.id,
          category,
          comment: extras.comment.trim() || undefined,
          paymentMethod: extras.paymentMethod,
          offeredFare: quote.bookingMode === 'offers' ? extras.offeredFare : undefined,
        },
        { idempotencyKey }
      )
    ).then(toRide),

  offers: (rideId) =>
    call(api.get<BidView[]>(`/api/rides/${rideId}/bids`)).then((l) => l.map(toOffer)),

  watchOffers(rideId, onOffer, onGone) {
    const offBid = client.on<BidView>(
      'ride:bid',
      (b) => b.tripId === rideId && onOffer(toOffer(b))
    );
    const offGone = client.on<{ tripId: string; bidId: string }>(
      'ride:bidExpired',
      (e) => e.tripId === rideId && onGone(e.bidId)
    );
    return () => {
      offBid();
      offGone();
    };
  },

  acceptOffer: (rideId, offerId) =>
    call(api.post<TripView>(`/api/rides/${rideId}/bids/${offerId}/accept`)).then(toRide),
  declineOffer: (rideId, offerId) =>
    call(api.post<void>(`/api/rides/${rideId}/bids/${offerId}/decline`)),
  changeFare: (rideId, amount) =>
    call(api.patch<TripView>(`/api/rides/${rideId}/offer`, { amount })).then(toRide),

  checkout: (paymentId) => call(api.post<{ url: string }>(`/api/payments/${paymentId}/checkout`)),
  payCash: (paymentId) =>
    call(api.post<PaymentView>(`/api/payments/${paymentId}/pay-cash`)).then(toPayment),
  payment: (paymentId) => call(api.get<PaymentView>(`/api/payments/${paymentId}`)).then(toPayment),

  cancel: (rideId, reason) =>
    call(api.post<TripView>(`/api/rides/${rideId}/cancel`, { reason })).then(toRide),

  rate: (rideId, stars, feedback) =>
    call(
      api.post<TripView>(`/api/rides/${rideId}/rate`, { stars, feedback: feedback || undefined })
    ).then(toRide),

  history: () => call(api.get<TripView[]>('/api/rides/history')).then((list) => list.map(toRide)),

  active: () =>
    call(api.get<TripView | null>('/api/rides/active')).then((t) => (t ? toRide(t) : null)),

  get: (rideId) => call(api.get<TripView>(`/api/rides/${rideId}`)).then(toRide),

  /**
   * Live updates: `ride:update` (status, driver) and `trip:location` (the
   * driver's GPS) over Socket.IO. The ride is re-read after every reconnect,
   * and every 10 s while the socket is down, so nothing is missed on a weak
   * network. The ETA is the real road time from the driver's last position,
   * worked out by our Dijkstra (at most every 20 s).
   */
  watch(rideId, onUpdate) {
    let current: Ride | null = null;
    let etaAt = 0;
    let etaBusy = false;
    let closed = false;

    const push = (next: Ride) => {
      if (closed) return;
      const prev = current;
      // keep the newest driver position, whichever channel it came from
      const keepPos =
        prev?.driverPosition &&
        (!next.driverPosition || next.driverPosition.at < prev.driverPosition.at);
      current = {
        ...next,
        driverPosition: keepPos ? prev!.driverPosition : next.driverPosition,
        etaMin: prev && prev.status === next.status ? (next.etaMin ?? prev.etaMin) : next.etaMin,
      };
      onUpdate(current);
      void updateEta();
    };

    async function updateEta() {
      const r = current;
      if (!r?.driverPosition || etaBusy || Date.now() - etaAt < ETA_EVERY_MS) return;
      const target =
        r.status === 'accepted' ? r.pickup : r.status === 'in_progress' ? r.dropoff : null;
      if (!target) return;
      etaBusy = true;
      try {
        const plan = await api.post<RoutePlan>('/api/routing/plan', {
          pickup: { lat: r.driverPosition.lat, lng: r.driverPosition.lng },
          dropoff: { lat: target.lat, lng: target.lng },
          optimize: 'time',
        });
        etaAt = Date.now();
        if (current && current.status === r.status)
          push({ ...current, etaMin: Math.max(1, Math.round(plan.durationMin)) });
      } catch {
        etaAt = Date.now(); // try again later
      } finally {
        etaBusy = false;
      }
    }

    const reload = () => {
      realRides
        .get(rideId)
        .then(push)
        .catch(() => {});
    };

    const offUpdate = client.on<TripView>('ride:update', (t) => t.id === rideId && push(toRide(t)));
    const offLocation = client.on<{
      tripId: string;
      lat: number;
      lng: number;
      heading?: number;
      at: number;
    }>('trip:location', (p) => {
      if (p.tripId !== rideId || !current) return;
      push({
        ...current,
        driverPosition: { lat: p.lat, lng: p.lng, heading: p.heading ?? 0, at: p.at },
      });
    });
    // payment status changes after the ride come from the server only (driver's cash confirmation, gateway)
    const offPayment = client.on<PaymentView & { trip: string }>('payment:update', (p) => {
      if (p.trip !== rideId || !current) return;
      push({ ...current, payment: toPayment(p) });
    });
    const offStatus = client.onRealtime((s) => s === 'online' && reload());
    const poll = setInterval(() => client.realtime() !== 'online' && reload(), 10_000);
    reload();

    return () => {
      closed = true;
      offUpdate();
      offLocation();
      offPayment();
      offStatus();
      clearInterval(poll);
    };
  },
};
