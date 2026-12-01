import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { RideCategory } from '@azadmove/shared';
import { rideService, type Quote, type RequestExtras, type Ride } from '@/services';
import { canMove, isActive } from '@azadmove/app-core';
import { useSession } from './session';

interface RideValue {
  ride: Ride | null;
  /** true while the ride in progress is being re-read from the server after a start-up */
  restoring: boolean;
  request: (quote: Quote, category: RideCategory, extras: RequestExtras) => Promise<Ride>;
  /** offers mode: the passenger accepted a driver's offer (the server returns the assigned ride) */
  setAccepted: (ride: Ride) => void;
  cancel: (reason: string) => Promise<void>;
  rate: (stars: number, feedback: string) => Promise<void>;
  clear: () => void;
}

const Ctx = createContext<RideValue | null>(null);

/**
 * The passenger's current ride and its live updates. After an app restart
 * (or a sign-in on another phone) the ride still in progress is loaded from
 * the server, so the passenger lands back on the trip.
 */
export function RideProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  // rides belong to passenger mode; in driver mode the server refuses /api/rides
  const userId = session?.mode === 'passenger' ? session.user.id : null;
  // the ride is remembered together with its owner, so it never leaks to the next account
  const [state, setState] = useState<{ owner: string; ride: Ride } | null>(null);
  const ride = state && state.owner === userId ? state.ride : null;
  // one idempotency key per (quote, category): retries after a timeout reuse it
  const keys = useRef(new Map<string, string>());

  const setRide = useCallback(
    (next: Ride | null) => setState(next && userId ? { owner: userId, ride: next } : null),
    [userId]
  );

  // the user whose active ride has been looked up; the ride screens wait for it
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  const restoring = !!userId && restoredFor !== userId;

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    rideService
      .active()
      .then(
        (r) =>
          alive &&
          r &&
          setState((cur) => (cur?.owner === userId ? cur : { owner: userId, ride: r }))
      )
      .catch(() => {})
      .finally(() => alive && setRestoredFor(userId));
    return () => {
      alive = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!ride?.id || !userId) return;
    return rideService.watch(ride.id, (next) =>
      // ignore out-of-order updates that would move the ride backwards
      setState((cur) => {
        if (!cur || cur.owner !== userId || cur.ride.id !== next.id) return cur;
        if (cur.ride.status !== next.status && !canMove(cur.ride.status, next.status)) return cur;
        return { owner: userId, ride: next };
      })
    );
  }, [ride?.id, userId]);

  const request = useCallback(
    async (quote: Quote, category: RideCategory, extras: RequestExtras) => {
      // a retry of the same booking reuses its key; a changed offer, method or comment is a new booking
      const slot = `${quote.id}:${category}:${extras.offeredFare ?? ''}:${extras.paymentMethod}:${extras.comment}`;
      let key = keys.current.get(slot);
      if (!key) {
        key = `ride_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        keys.current.set(slot, key);
      }
      const created = await rideService.request(quote, category, extras, key);
      setRide(created);
      return created;
    },
    [setRide]
  );

  const cancel = useCallback(
    async (reason: string) => {
      if (!ride) return;
      setRide(await rideService.cancel(ride.id, reason));
    },
    [ride, setRide]
  );

  const rate = useCallback(
    async (stars: number, feedback: string) => {
      if (!ride) return;
      setRide(await rideService.rate(ride.id, stars, feedback));
    },
    [ride, setRide]
  );

  const clear = useCallback(() => setState(null), []);
  const setAccepted = useCallback((next: Ride) => setRide(next), [setRide]);

  const value = useMemo(
    () => ({ ride, restoring, request, setAccepted, cancel, rate, clear }),
    [ride, restoring, request, setAccepted, cancel, rate, clear]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRide() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRide outside RideProvider');
  return v;
}

export const hasActiveRide = (ride: Ride | null) => !!ride && isActive(ride.status);
