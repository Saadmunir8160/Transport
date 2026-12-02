import type { LatLng, RideCategory } from '@azadmove/shared';
import { api } from '@/lib/api';
import { call } from './real';

/** A service city as the server lists it (admins add and configure them). */
export interface City {
  id: string;
  name: { en: string; ur: string };
  region: string;
  center: LatLng;
  zoom: number;
  enabled: boolean;
  services: { local: boolean; intercity: boolean };
  vehicleCategories: RideCategory[];
  /** key of the app's own regional artwork */
  artwork: string;
}

export interface ResolvedPosition {
  /** null outside every service city: the app then asks the user to choose */
  city: City | null;
  area: string | null;
  address: { title: string; subtitle: string } | null;
}

export interface NearbyDriver extends LatLng {
  category: RideCategory;
}

const qs = (o: Record<string, string | number | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');

export const cityService = {
  list: () => call(api.get<City[]>('/api/cities')),
  resolve: (p: LatLng, lang: 'en' | 'ur') => call(api.get<ResolvedPosition>(`/api/cities/resolve?${qs({ lat: p.lat, lng: p.lng, lang })}`)),
  /** remember the city on the account too (the phone keeps its own copy in preferences) */
  setMine: (cityId: string) => call(api.patch<unknown>('/api/me/city', { cityId })),
  /** available drivers around a point (rounded positions, no identity) */
  nearby: (p: LatLng, category?: RideCategory) => call(api.get<NearbyDriver[]>(`/api/rides/nearby?${qs({ lat: p.lat, lng: p.lng, category })}`)),
  /** readable address for a map point (pin picking) */
  reverse: (p: LatLng, lang: 'en' | 'ur') =>
    call(api.get<{ title: string; subtitle: string; area?: string; source: string } | null>(`/api/maps/reverse?${qs({ lat: p.lat, lng: p.lng, lang })}`)),
};

export const cityName = (c: Pick<City, 'name'>, lang: string) => (lang === 'ur' ? c.name.ur : c.name.en);
