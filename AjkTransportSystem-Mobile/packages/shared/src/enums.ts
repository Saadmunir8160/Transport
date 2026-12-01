// Values here are stored in MongoDB and sent over the API, so renaming one is
// a data migration, not a refactor.

export const USER_ROLES = ['passenger', 'driver'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ADMIN_ROLES = ['super_admin', 'operations', 'verifier', 'finance'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

// Local ride categories (on-demand). Intercity vehicle types are below.
export const RIDE_CATEGORIES = ['bike', 'rickshaw', 'car', 'car_ac'] as const;
export type RideCategory = (typeof RIDE_CATEGORIES)[number];

// Intercity: seats on scheduled vehicles between cities.
export const INTERCITY_VEHICLES = ['car', 'van', 'coaster', 'bus'] as const;
export type IntercityVehicle = (typeof INTERCITY_VEHICLES)[number];

export const SCHEDULE_STATUSES = ['scheduled', 'boarding', 'departed', 'arrived', 'cancelled'] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const SEAT_STATUSES = ['confirmed', 'cancelled', 'boarded', 'no_show'] as const;
export type SeatStatus = (typeof SEAT_STATUSES)[number];

export const RIDE_STATUSES = [
  'searching',
  'accepted',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
  'no_driver',
] as const;
export type RideStatus = (typeof RIDE_STATUSES)[number];

export const ACTIVE_RIDE_STATUSES: readonly RideStatus[] = [
  'searching',
  'accepted',
  'arrived',
  'in_progress',
];

export const VERIFICATION_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const TERRAINS = ['city', 'plain', 'hill', 'mountain'] as const;
export type Terrain = (typeof TERRAINS)[number];

export const ROUTE_OPTIMIZE = ['time', 'distance'] as const;
export type RouteOptimize = (typeof ROUTE_OPTIMIZE)[number];

/** how a city books local rides: a fixed fare offered to one driver at a time, or passenger offers with driver counter-offers */
export const BOOKING_MODES = ['fixed', 'offers'] as const;
export type BookingMode = (typeof BOOKING_MODES)[number];

/** card is a future integration and is never enabled */
export const PAYMENT_METHODS = ['cash', 'jazzcash', 'easypaisa', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const DIGITAL_PAYMENT_METHODS = ['jazzcash', 'easypaisa'] as const;

export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded', 'cancelled'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BID_STATUSES = ['open', 'accepted', 'declined', 'expired', 'closed', 'withdrawn'] as const;
export type BidStatus = (typeof BID_STATUSES)[number];

/** longest passenger comment ("Comments & wishes") */
export const RIDE_COMMENT_MAX = 300;

export const LANGUAGES = ['en', 'ur'] as const;
export type Language = (typeof LANGUAGES)[number];
