import { useEffect, useState } from 'react';
import { usePreferences } from '@azadmove/app-core';
import { cityService, type City } from '@/services/cities';

// the list changes rarely (admins edit it); one fetch per app run is enough, retried after a failure
let cache: Promise<City[]> | null = null;
export function loadCities(force = false) {
  if (!cache || force) cache = cityService.list().catch((e) => ((cache = null), Promise.reject(e)));
  return cache;
}

/** All service cities, and the one saved on "Where are you?" (null until the list loads). */
export function useCities() {
  const { cityId } = usePreferences();
  const [cities, setCities] = useState<City[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    loadCities().then(
      (l) => alive && setCities(l),
      () => alive && setError(true)
    );
    return () => {
      alive = false;
    };
  }, []);
  const city = cities?.find((c) => c.id === cityId) ?? null;
  return { cities, city, cityId, error };
}
