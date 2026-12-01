import type {
  Language,
  LatLng,
  RideCategory,
  RideStatus,
  RouteOptimize,
  RoutePlan,
} from '@azadmove/shared';
import type { FareBreakdown } from '@azadmove/app-core';
import type { DriverProfile, RegistrationInput } from '@/driver/services/types';

/**
 * Contracts between the app and the AJK Transport API. Screens only talk to
 * these interfaces; the implementation is the real HTTP + SignalR client in
 * services/real.
 */

export interface User {
  id: string;
  name: string;
  phone: string;
  language: Language;
}

/** One account per phone number with two modes (like inDrive): ride, or drive. */
export type Mode = 'passenger' | 'driver';

export interface Session {
  user: User;
  /** the mode this session is signed in to (the server enforces it on every request) */
  mode: Mode;
  /** the modes this account can use; "driver" once a driver profile exists */
  modes: Mode[];
  /** the account's driver profile, if it has one */
  driver: DriverProfile | null;
  /** 15-minute access token */
  token: string;
  /** long-lived, rotating */
  refreshToken: string;
}

export interface Stop extends LatLng {
  label: string;
  sublabel?: string;
}

export interface SavedPlace extends Stop {
  key: string;
}

export type { FareBreakdown };

export interface CategoryOption {
  category: RideCategory;
  seats: number;
  fare: FareBreakdown;
  /** offers mode: the fare the server recommends and the range the passenger may offer */
  recommended?: number;
  offer?: { min: number; max: number };
}

export type BookingMode = 'fixed' | 'offers';
export type PaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'card';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled';

export interface Quote {
  id: string;
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  /** road-shaped line for the map (Google Routes); absent → draw the Dijkstra path */
  shape?: LatLng[] | null;
  /** only vehicle types with an admin-set fare; may be empty */
  options: CategoryOption[];
  /** the pickup city's booking mode: fixed fare, or the passenger offers a fare */
  bookingMode: BookingMode;
  /** payment methods the passenger can really use here (cash at least) */
  paymentMethods: PaymentMethod[];
  expiresAt: number;
}

/** what the passenger adds to a booking */
export interface RequestExtras {
  /** "Comments & wishes" (max 300 characters) */
  comment: string;
  paymentMethod: PaymentMethod;
  /** offers mode only */
  offeredFare?: number;
}

/** a driver's answer to the passenger's offer (offers mode) */
export interface DriverOffer {
  id: string;
  rideId: string;
  amount: number;
  /** accept = takes the passenger's fare; counter = asks for more */
  kind: 'accept' | 'counter';
  etaMin: number | null;
  approachKm: number | null;
  expiresAt: number;
  driver: {
    id: string;
    name: string;
    rating: number | null;
    completedTrips: number;
    vehicle: { category: RideCategory; make: string; colour: string; plate: string } | null;
  };
}

export interface RidePayment {
  id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  verifiedVia: string | null;
  failureReason: string | null;
}

export interface DriverInfo {
  id: string;
  name: string;
  /** only while the ride is active */
  phone?: string;
  /** null until the driver has been rated */
  rating: number | null;
  completedTrips?: number;
  vehicle: { model: string; colour: string; plate: string };
}

export interface DriverPosition extends LatLng {
  heading: number;
  /** epoch ms the position was recorded */
  at: number;
}

export interface Ride {
  id: string;
  status: RideStatus;
  category: RideCategory;
  pickup: Stop;
  dropoff: Stop;
  route: RoutePlan;
  estimatedFare: FareBreakdown;
  finalFare?: number;
  /** read to the driver at pickup; only sent while the ride is active */
  pin?: string;
  driver?: DriverInfo;
  driverPosition?: DriverPosition;
  etaMin?: number;
  createdAt: number;
  endedAt?: number;
  cancelReason?: string;
  rating?: number;
  feedback?: string;
  bookingMode: BookingMode;
  /** offers mode: the passenger's current offer, its allowed range, and the fare agreed with the driver (locked) */
  offeredFare?: number;
  offerRange?: { min: number; max: number };
  agreedFare?: number;
  comment: string;
  paymentMethod: PaymentMethod;
  /** after the ride: the payment and its status (from the server only) */
  payment?: RidePayment;
}

export interface VerificationStart {
  verificationId: string;
  /** the server emails a 6-digit code */
  method: 'email';
  /** where it was sent, partly hidden (e.g. a•••••@gmail.com) */
  sentTo?: string;
  /** only a development server returns it; never in production */
  previewCode?: string;
}

/** Proof of the email address: the typed 6-digit code. */
export type CodeProof = { code: string };

export interface AuthService {
  /** `identifier` is an email address or a mobile number */
  signIn(identifier: string, password: string, mode: Mode): Promise<Session>;
  /** a fresh session in the other mode; the old one is ended */
  switchMode(session: Session, mode: Mode): Promise<Session>;
  /** adds a driver profile (pending approval) and returns a driver-mode session */
  becomeDriver(input: RegistrationInput): Promise<Session>;
  /** the account as the server has it now (driver verification status, ...) */
  refresh(session: Session): Promise<Session>;
  startSignUp(input: { name: string; email: string; phone: string; password: string }): Promise<VerificationStart>;
  completeSignUp(verificationId: string, proof: CodeProof): Promise<Session>;
  /** `identifier` is an email address or a mobile number; the code goes to the account's email */
  startReset(identifier: string): Promise<VerificationStart>;
  verifyReset(verificationId: string, proof: CodeProof): Promise<{ resetToken: string }>;
  completeReset(resetToken: string, password: string): Promise<void>;
  updateProfile(session: Session, patch: Partial<Pick<User, 'name' | 'language'>>): Promise<User>;
  signOut(session: Session): Promise<void>;
}

export interface RideService {
  quote(pickup: Stop, dropoff: Stop, optimize: RouteOptimize): Promise<Quote>;
  request(
    quote: Quote,
    category: RideCategory,
    extras: RequestExtras,
    idempotencyKey: string
  ): Promise<Ride>;
  /** offers mode: live driver offers (resync), accept / decline one, change the passenger's offer */
  offers(rideId: string): Promise<DriverOffer[]>;
  watchOffers(
    rideId: string,
    onOffer: (o: DriverOffer) => void,
    onGone: (offerId: string) => void
  ): () => void;
  acceptOffer(rideId: string, offerId: string): Promise<Ride>;
  declineOffer(rideId: string, offerId: string): Promise<void>;
  changeFare(rideId: string, amount: number): Promise<Ride>;
  /** digital payment after the ride: the gateway's page; or fall back to cash */
  checkout(paymentId: string): Promise<{ url: string }>;
  payCash(paymentId: string): Promise<RidePayment>;
  payment(paymentId: string): Promise<RidePayment>;
  cancel(rideId: string, reason: string): Promise<Ride>;
  rate(rideId: string, stars: number, feedback: string): Promise<Ride>;
  history(): Promise<Ride[]>;
  /** the ride still in progress after an app restart, if any */
  active(): Promise<Ride | null>;
  get(rideId: string): Promise<Ride>;
  /** live updates for one ride; returns an unsubscribe function */
  watch(rideId: string, onUpdate: (ride: Ride) => void): () => void;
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
