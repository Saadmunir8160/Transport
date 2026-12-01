import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Location from 'expo-location';
import { useNetInfo } from '@react-native-community/netinfo';
import type { LatLng } from '@azadmove/shared';

/** true only when the OS reports no connection (unknown counts as online). */
export function useOffline(): boolean {
  const net = useNetInfo();
  return net.isConnected === false || net.isInternetReachable === false;
}

export type LocationState =
  | { status: 'checking' }
  | { status: 'denied' }
  | { status: 'unavailable' }
  | { status: 'ok'; coords: LatLng; accuracyM: number | null };

/** Reports the last known fix first (fast), then a fresh one. Foreground permission only. */
export async function readLocation(report: (s: LocationState) => void): Promise<void> {
  let haveFix = false;
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return report({ status: 'denied' });
    const last = await Location.getLastKnownPositionAsync();
    if (last) {
      haveFix = true;
      report({ status: 'ok', coords: { lat: last.coords.latitude, lng: last.coords.longitude }, accuracyM: last.coords.accuracy });
    }
    const fresh = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    report({ status: 'ok', coords: { lat: fresh.coords.latitude, lng: fresh.coords.longitude }, accuracyM: fresh.coords.accuracy });
  } catch {
    if (!haveFix) report({ status: 'unavailable' });
  }
}

export function useCurrentLocation(): LocationState & { refresh: () => void } {
  const [state, setState] = useState<LocationState>({ status: 'checking' });

  useEffect(() => {
    let alive = true;
    void readLocation((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(() => void readLocation(setState), []);
  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}
