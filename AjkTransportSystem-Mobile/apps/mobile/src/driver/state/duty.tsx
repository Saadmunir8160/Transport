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
import * as Location from 'expo-location';
import type { LatLng } from '@azadmove/shared';
import { readLocation } from '@azadmove/app-core';
import {
  driverService,
  ServiceError,
  type DriverTrip,
  type Offer,
  type RideRequest,
} from '@/driver/services';
import { onlineBlock, type OnlineBlock } from '@/driver/logic/rules';
import { useSession } from '@/driver/session';
import { useLocale } from '@azadmove/ui';
import {
  startTripTracking,
  stopTripTracking,
  type BackgroundResult,
} from '@/driver/lib/backgroundLocation';

interface DutyValue {
  online: boolean;
  busy: boolean;
  block: OnlineBlock;
  /** the phone's last GPS fix while online; `at` = when it was taken (ms) */
  position: (LatLng & { heading: number; at: number }) | null;
  offer: Offer | null;
  /** offers mode: ride requests this driver was asked about (nearest-driver ranking) */
  requests: RideRequest[];
  /** answer a request: the passenger's fare, or a counter-offer */
  bid: (requestId: string, amount: number) => Promise<void>;
  dismiss: (requestId: string) => Promise<void>;
  trip: DriverTrip | null;
  /** 'denied' when "Allow all the time" was refused - shown as a warning on the trip screen */
  background: BackgroundResult | null;
  setOnline: (on: boolean) => Promise<void>;
  accept: () => Promise<void>;
  decline: () => Promise<void>;
  clearTrip: () => void;
}

const Ctx = createContext<DutyValue | null>(null);

/**
 * The driver's working state: online/offline, location sharing, incoming
 * offers and the current trip.
 *
 * Location (ARCHITECTURE.md §10): watched only while online - every 5 s or
 * 25 m when waiting, every 3 s or 15 m on a trip - and the watch is removed
 * the moment the driver goes offline or signs out. During a trip, background
 * tracking with a foreground-service notification also runs (lib/backgroundLocation).
 */
export function DutyProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const [online, setOnlineState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [block, setBlock] = useState<OnlineBlock>(null);
  const [position, setPosition] = useState<(LatLng & { heading: number; at: number }) | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [trip, setTrip] = useState<DriverTrip | null>(null);
  const watch = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => driverService.onOffer(setOffer), []);

  // offers mode: live requests, and the ride the passenger gave this driver by accepting their offer
  const [requests, setRequests] = useState<RideRequest[]>([]);
  useEffect(
    () =>
      driverService.onRequests((e) =>
        setRequests((list) => {
          if (e.type === 'request')
            return [e.request, ...list.filter((r) => r.id !== e.request.id)];
          if (e.type === 'closed') return list.filter((r) => r.id !== e.id);
          if (e.type === 'updated')
            return list.map((r) =>
              r.id === e.id ? { ...r, offeredFare: e.offeredFare, counter: e.counter } : r
            );
          return list.map((r) =>
            r.id === e.id && r.myBid?.id === e.bidId
              ? { ...r, myBid: { ...r.myBid, status: e.status } }
              : r
          );
        })
      ),
    []
  );
  useEffect(
    () =>
      driverService.onAssigned((t) => {
        setTrip((cur) => (cur && cur.id === t.id ? cur : t));
        setRequests((list) => list.filter((r) => r.id !== t.id));
      }),
    []
  );

  // after an app restart: back onto the trip in progress, or safely offline on the server
  const sessionId = session?.driver.id ?? null;
  useEffect(() => {
    if (!sessionId || !session) return;
    let alive = true;
    driverService
      .resume(session)
      .then((t) => {
        if (!alive || !t) return;
        setTrip(t);
        setOnlineState(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // only when a different driver signs in, not on every profile change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (!trip?.id) return;
    // the car's position always comes from the phone's own GPS (below)
    return driverService.watchTrip(trip.id, (t) => setTrip(t));
  }, [trip?.id]);

  const onTrip =
    !!trip &&
    (trip.status === 'accepted' || trip.status === 'arrived' || trip.status === 'in_progress');
  // a driver without a session is never online, whatever the last toggle said
  const isOnline = online && !!session;

  const stopWatch = useCallback(() => {
    watch.current?.remove();
    watch.current = null;
  }, []);

  // background tracking only while a trip is active and the driver is online
  const { lang } = useLocale();
  const [background, setBackground] = useState<BackgroundResult | null>(null);
  const tracking = isOnline && onTrip;
  useEffect(() => {
    if (!tracking) {
      void stopTripTracking();
      return;
    }
    let alive = true;
    void startTripTracking(lang).then((r) => alive && setBackground(r));
    return () => {
      alive = false;
    };
  }, [tracking, lang]);

  // (re)start the GPS watch with the right interval whenever duty changes
  useEffect(() => {
    if (!isOnline) return stopWatch();
    let cancelled = false;
    Location.watchPositionAsync(
      onTrip
        ? { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 15 }
        : { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 25 },
      (loc) => {
        const p = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          heading: loc.coords.heading ?? 0,
        };
        driverService.reportLocation(p);
        setPosition({ ...p, at: loc.timestamp || Date.now() });
      }
    )
      .then((sub) => {
        if (cancelled) sub.remove();
        else {
          stopWatch();
          watch.current = sub;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOnline, onTrip, stopWatch]);

  useEffect(() => () => stopWatch(), [stopWatch]);

  const setOnline = useCallback(
    async (on: boolean) => {
      if (!session) return;
      setBusy(true);
      setBlock(null);
      try {
        if (!on) {
          await driverService.setOnline(session, false, null);
          setOnlineState(false);
          stopWatch();
          return;
        }
        let at: LatLng | null = null;
        const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
        if (perm?.granted) {
          await readLocation((s) => {
            if (s.status === 'ok') at = s.coords;
          });
        }
        const reason = onlineBlock({
          verification: session.driver.verification,
          active: session.driver.active,
          hasLocation: !!at,
        });
        if (reason) return setBlock(reason);
        await driverService.setOnline(session, true, at);
        if (at) setPosition({ ...(at as LatLng), heading: 0, at: Date.now() });
        setOnlineState(true);
      } catch (e) {
        // only the reasons the screen can explain; anything else (network...) just stays offline
        const code = e instanceof ServiceError ? e.code : '';
        setBlock(
          code === 'not_verified' || code === 'no_location' || code === 'inactive' ? code : null
        );
      } finally {
        setBusy(false);
      }
    },
    [session, stopWatch]
  );

  const accept = useCallback(async () => {
    if (!offer) return;
    try {
      setTrip(await driverService.accept(offer.id));
    } catch {
      // taken by the timeout, withdrawn by the passenger, or offered elsewhere
    } finally {
      setOffer(null);
    }
  }, [offer]);

  const decline = useCallback(async () => {
    if (!offer) return;
    setOffer(null);
    await driverService.decline(offer.id).catch(() => {});
  }, [offer]);

  const clearTrip = useCallback(() => setTrip(null), []);

  // after going online (or a reconnect): the requests this driver is already part of
  useEffect(() => {
    if (!isOnline) return;
    let alive = true;
    driverService
      .requests()
      .then((l) => alive && setRequests(l))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isOnline]);

  const bid = useCallback(async (requestId: string, amount: number) => {
    const mine = await driverService.bid(requestId, amount);
    setRequests((list) =>
      list.map((r) =>
        r.id === requestId
          ? {
              ...r,
              myBid: mine,
              countersLeft:
                amount !== r.offeredFare && r.countersLeft !== null
                  ? Math.max(0, r.countersLeft - 1)
                  : r.countersLeft,
            }
          : r
      )
    );
  }, []);

  const dismiss = useCallback(async (requestId: string) => {
    setRequests((list) => list.filter((r) => r.id !== requestId));
    await driverService.dismiss(requestId).catch(() => {});
  }, []);

  // offline: no requests are shown
  const shownRequests = useMemo(
    () => (isOnline && !trip ? requests : []),
    [isOnline, trip, requests]
  );

  const value = useMemo(
    () => ({
      online: isOnline,
      busy,
      block,
      position,
      offer,
      requests: shownRequests,
      bid,
      dismiss,
      trip,
      background: tracking ? background : null,
      setOnline,
      accept,
      decline,
      clearTrip,
    }),
    [
      isOnline,
      busy,
      block,
      position,
      offer,
      shownRequests,
      bid,
      dismiss,
      trip,
      tracking,
      background,
      setOnline,
      accept,
      decline,
      clearTrip,
    ]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDuty() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDuty outside DutyProvider');
  return v;
}
