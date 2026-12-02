import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNetwork as useCoreNetwork } from '@azadmove/app-core';
import { api } from '@/lib/api';
import { KEYS, prefs } from '@/lib/storage';
import type { SavedPlace } from '@/services';

export { useOffline, useCurrentLocation, searchPlaces, nearestPlace, type LocationState, type NetworkData } from '@azadmove/app-core';

/** The AJK road network from this app's API. */
export const useNetwork = () => useCoreNetwork(api);

/**
 * Server feature flags (GET /api/health). Intercity stays hidden unless the
 * server says it is on; it is off until the supervisor approves the extension.
 */
export function useFeatures() {
  const [features, setFeatures] = useState<{ intercity: boolean }>({ intercity: false });
  useEffect(() => {
    let alive = true;
    api
      .health()
      .then((h) => alive && setFeatures({ intercity: !!h.features?.intercity }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return features;
}

// ------------------------------------------------------------- saved places

export function useSavedPlaces() {
  const [list, setList] = useState<SavedPlace[]>([]);

  useEffect(() => {
    prefs.get<SavedPlace[]>(KEYS.savedPlaces, []).then(setList);
  }, []);

  const save = useCallback(async (place: SavedPlace) => {
    const next = [place, ...(await prefs.get<SavedPlace[]>(KEYS.savedPlaces, [])).filter((p) => p.key !== place.key)];
    await prefs.set(KEYS.savedPlaces, next);
    setList(next);
  }, []);

  const remove = useCallback(async (key: string) => {
    const next = (await prefs.get<SavedPlace[]>(KEYS.savedPlaces, [])).filter((p) => p.key !== key);
    await prefs.set(KEYS.savedPlaces, next);
    setList(next);
  }, []);

  return useMemo(() => ({ list, save, remove }), [list, save, remove]);
}

// ------------------------------------------------------------- profile extras

export interface EmergencyContact {
  name: string;
  phone: string;
}

export function useEmergencyContact() {
  const [contact, setContact] = useState<EmergencyContact | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    prefs.get<{ emergency: EmergencyContact | null }>(KEYS.profileExtras, { emergency: null }).then((p) => {
      setContact(p.emergency);
      setLoaded(true);
    });
  }, []);
  const save = useCallback(async (c: EmergencyContact | null) => {
    await prefs.set(KEYS.profileExtras, { emergency: c });
    setContact(c);
  }, []);
  return { contact, loaded, save };
}
