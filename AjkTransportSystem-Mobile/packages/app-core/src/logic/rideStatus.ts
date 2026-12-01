import type { RideStatus } from '@azadmove/shared';

/**
 * Allowed ride status transitions. The client applies an update only if it is
 * a legal move from the status it already has - so a late or duplicated
 * socket message (common on weak mountain networks) can never move a ride
 * backwards, e.g. from "in_progress" back to "arrived".
 */
const NEXT: Record<RideStatus, readonly RideStatus[]> = {
  searching: ['accepted', 'cancelled', 'no_driver'],
  accepted: ['arrived', 'cancelled', 'searching'], // back to searching if the driver cancels
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
  no_driver: [],
};

export const canMove = (from: RideStatus, to: RideStatus) => from === to || NEXT[from].includes(to);

export const isActive = (s: RideStatus) => s === 'searching' || s === 'accepted' || s === 'arrived' || s === 'in_progress';

export const isFinished = (s: RideStatus) => !isActive(s);

/** Which screen a ride in this status belongs on. */
export function screenFor(s: RideStatus): 'finding' | 'trip' | 'complete' | 'home' {
  if (s === 'searching') return 'finding';
  if (s === 'accepted' || s === 'arrived' || s === 'in_progress') return 'trip';
  if (s === 'completed') return 'complete';
  return 'home';
}

/** GPS freshness for the driver marker (ARCHITECTURE.md §10). */
export function gpsFreshness(at: number | undefined, now: number): 'live' | 'stale' | 'lost' {
  if (at === undefined) return 'lost';
  const age = (now - at) / 1000;
  if (age < 20) return 'live';
  if (age <= 120) return 'stale';
  return 'lost';
}
