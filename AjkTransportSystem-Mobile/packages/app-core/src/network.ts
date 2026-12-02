import { useCallback, useEffect, useState } from 'react';
import { haversineKm, type LatLng, type PlaceNode } from '@azadmove/shared';
import type { ApiClient } from '@azadmove/api-client';

export interface NetworkData {
  places: PlaceNode[];
  segments: { id: string; from: string; to: string }[];
}

let cache: NetworkData | null = null;

/** Places and roads of the AJK network, from the server (cached for the session). */
export function useNetwork(api: ApiClient) {
  const [data, setData] = useState<NetworkData | null>(cache);
  const [error, setError] = useState(false);

  const fetchNetwork = useCallback(
    () =>
      api.get<NetworkData>('/api/routing/network').then((d) => {
        cache = d;
        return d;
      }),
    [api]
  );

  useEffect(() => {
    if (cache) return;
    let alive = true;
    fetchNetwork()
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [fetchNetwork]);

  const reload = useCallback(() => {
    setError(false);
    fetchNetwork()
      .then(setData)
      .catch(() => setError(true));
  }, [fetchNetwork]);

  return { data, error, reload };
}

const normalise = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Search in English and Urdu names; cities first, or nearest first when `near` is given. */
export function searchPlaces(places: PlaceNode[], query: string, near?: LatLng): PlaceNode[] {
  const q = normalise(query);
  const rank = (p: PlaceNode) => (p.kind === 'city' ? 0 : p.kind === 'town' ? 1 : 2);
  return places
    .filter((p) => !q || normalise(`${p.name.en} ${p.name.ur} ${p.district}`).includes(q))
    .sort((a, b) =>
      near ? haversineKm(near, a) - haversineKm(near, b) : rank(a) - rank(b) || a.name.en.localeCompare(b.name.en)
    );
}

export function nearestPlace(places: PlaceNode[], p: LatLng): PlaceNode | undefined {
  return [...places].sort((a, b) => haversineKm(p, a) - haversineKm(p, b))[0];
}
