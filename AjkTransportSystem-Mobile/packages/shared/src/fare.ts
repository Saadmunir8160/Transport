/**
 * The local-ride fare formula (ARCHITECTURE.md §15.3), shared by the server
 * (which decides the real fare) and the apps (which only show estimates):
 *
 *   fare = max(minimumFare, baseFare + perKm × km + perMin × minutes)
 *
 * rounded to the nearest 10 rupees.
 */
export interface FareRate {
  base: number;
  perKm: number;
  perMin: number;
  minimumFare: number;
  seats: number;
}

export interface FareBreakdown {
  base: number;
  perKm: number;
  perMin: number;
  distancePart: number;
  timePart: number;
  minimumFare: number;
  minimumApplied: boolean;
  total: number;
  /** rates are sample/demo values, not real admin-configured ones */
  preview: boolean;
}

export const roundFare = (n: number) => Math.round(n / 10) * 10;

export function estimateFare(rate: FareRate, km: number, minutes: number, preview: boolean): FareBreakdown {
  const distancePart = rate.perKm * km;
  const timePart = rate.perMin * minutes;
  const raw = rate.base + distancePart + timePart;
  const minimumApplied = raw < rate.minimumFare;
  return {
    base: rate.base,
    perKm: rate.perKm,
    perMin: rate.perMin,
    distancePart: Math.round(distancePart),
    timePart: Math.round(timePart),
    minimumFare: rate.minimumFare,
    minimumApplied,
    total: roundFare(minimumApplied ? rate.minimumFare : raw),
    preview,
  };
}
