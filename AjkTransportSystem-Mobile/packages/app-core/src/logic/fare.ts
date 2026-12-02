import type { FareRate, RideCategory } from '@azadmove/shared';

// the formula itself lives in @azadmove/shared so the server and apps can never disagree
export { estimateFare, roundFare, type FareBreakdown, type FareRate } from '@azadmove/shared';

/**
 * SAMPLE RATES FOR PREVIEW MODE ONLY. They are not official fares and not
 * admin-configured values; every screen that shows them carries the
 * "Preview" label. Real rates come from the server's fare configuration.
 */
export const PREVIEW_RATES: Record<RideCategory, FareRate> = {
  bike: { base: 60, perKm: 22, perMin: 2, minimumFare: 120, seats: 1 },
  rickshaw: { base: 80, perKm: 30, perMin: 3, minimumFare: 150, seats: 3 },
  car: { base: 150, perKm: 55, perMin: 5, minimumFare: 300, seats: 4 },
  car_ac: { base: 220, perKm: 72, perMin: 6, minimumFare: 420, seats: 4 },
};
