import type {
  Language,
  LatLng,
  RideCategory,
  RoutePlan,
  VerificationStatus,
} from '@azadmove/shared';
import type { FareBreakdown } from '@azadmove/app-core';
import type { DocKind, EarningsEntry } from '@/driver/logic/rules';

/**
 * Contracts between the driver app and the backend; the implementation is the
 * real HTTP + Socket.IO client in services/real.
 */

export interface Vehicle {
  category: RideCategory;
  make: string;
  colour: string;
  plate: string;
  year: number;
}

export interface DriverProfile {
  id: string;
  name: string;
  phone: string;
  language: Language;
  cnic: string;
  vehicle: Vehicle;
  /** each document's review status, as reported by the server */
  documents: Partial<Record<DocKind, string>>;
  verification: VerificationStatus;
  /** reason given by the verifier when rejecting or suspending */
  rejectionReason?: string | null;
  active: boolean;
  /** null until rated */
  rating: number | null;
  ratingCount: number;
}

export interface DriverSession {
  driver: DriverProfile;
  /** 15-minute access token */
  token: string;
  /** long-lived, rotating */
  refreshToken: string;
}

export interface Stop extends LatLng {
  label: string;
}

export interface Offer {
  id: string;
  pickup: Stop;
  dropoff: Stop;
  /** rating is null for a passenger nobody has rated yet; phone only while the trip is active */
  passenger: { name: string; rating: number | null; phone?: string };
  approach: RoutePlan;
  route: RoutePlan;
  fare: FareBreakdown;
  /** epoch ms */
  expiresAt: number;
  seconds: number;
  /** the passenger's "Comments & wishes" (only the driver holding the offer receives it) */
  comment: string;
  paymentMethod: PaymentMethod;
}

export type PaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'card';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled';

/** offers mode: a ride request this driver was asked about (nearest-driver ranking) */
export interface RideRequest {
  id: string;
  category: RideCategory;
  pickup: Stop;
  dropoff: Stop;
  route: { distanceKm: number; durationMin: number; path: LatLng[] };
  /** the driver's road distance and time to the pickup (our Dijkstra) */
  approach: { distanceKm: number; durationMin: number } | null;
  /** the passenger's offer */
  offeredFare: number;
  recommended: number | null;
  /** a counter-offer must be above the offer and at most `max` */
  counter: { min: number; max: number };
  comment: string;
  paymentMethod: PaymentMethod;
  passenger: { name: string; rating: number | null };
  isDemo: boolean;
  /** this driver's own answer, if any */
  myBid: {
    id: string;
    amount: number;
    status: 'open' | 'accepted' | 'declined' | 'expired' | 'closed' | 'withdrawn';
    expiresAt: number;
  } | null;
  countersLeft: number | null;
}

export type RequestEvent =
  | { type: 'request'; request: RideRequest }
  | { type: 'updated'; id: string; offeredFare: number; counter: { min: number; max: number } }
  | { type: 'closed'; id: string }
  | { type: 'bid'; id: string; bidId: string; status: 'declined' | 'expired' };

export type TripStatus = 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

export interface DriverTrip {
  id: string;
  status: TripStatus;
  offer: Offer;
  position?: LatLng & { heading: number; at: number };
  finalFare?: number;
  cancelledBy?: 'driver' | 'passenger';
  passengerRating?: number;
  bookingMode: 'fixed' | 'offers';
  /** offers mode: the fare agreed with the passenger (locked) */
  agreedFare?: number;
  comment: string;
  paymentMethod: PaymentMethod;
  /** after the trip: from the server only (driver's cash confirmation or the gateway) */
  payment?: { id: string; method: PaymentMethod; status: PaymentStatus; amount: number };
}

/** what the signed-in account adds to become a driver (its name and phone are already known) */
export interface RegistrationInput {
  cnic: string;
  vehicle: Vehicle;
  /** photo file URIs on the phone */
  documents: Record<DocKind, string>;
}

export interface DriverService {
  /** the multipart body for POST /api/me/driver (CNIC, vehicle, five photos) */
  registrationForm(input: RegistrationInput): Promise<FormData>;
  refreshProfile(session: DriverSession): Promise<DriverProfile>;
  updateLanguage(session: DriverSession, language: Language): Promise<DriverProfile>;

  setOnline(session: DriverSession, online: boolean, at: LatLng | null): Promise<void>;
  reportLocation(at: LatLng & { heading: number }): void;
  onOffer(listener: (offer: Offer | null) => void): () => void;
  accept(offerId: string): Promise<DriverTrip>;
  decline(offerId: string): Promise<void>;

  /** offers mode: open requests (resync), live request events, answer one, hide one */
  requests(): Promise<RideRequest[]>;
  onRequests(listener: (e: RequestEvent) => void): () => void;
  bid(requestId: string, amount: number): Promise<NonNullable<RideRequest['myBid']>>;
  dismiss(requestId: string): Promise<void>;
  /** a ride assigned to this driver by the passenger accepting their offer */
  onAssigned(listener: (trip: DriverTrip) => void): () => void;

  watchTrip(tripId: string, listener: (trip: DriverTrip) => void): () => void;
  arrived(tripId: string): Promise<DriverTrip>;
  start(tripId: string, pin: string): Promise<DriverTrip>;
  complete(tripId: string): Promise<DriverTrip>;
  cancel(tripId: string, reason: string): Promise<DriverTrip>;
  /** records the cash payment as collected */
  cashCollected(tripId: string): Promise<void>;
  ratePassenger(tripId: string, stars: number): Promise<void>;
  /**
   * After an app restart: the trip still in progress (the driver stays online
   * for it), otherwise the driver is set offline on the server so no offers
   * arrive while the app is not watching the GPS.
   */
  resume(session: DriverSession): Promise<DriverTrip | null>;
  earnings(): Promise<EarningsEntry[]>;
}

export class ServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}
