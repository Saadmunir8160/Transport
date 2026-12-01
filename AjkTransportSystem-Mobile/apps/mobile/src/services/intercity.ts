import type { IntercityVehicle, LatLng } from '@azadmove/shared';
import { api } from '@/lib/api';
import { call } from './real';

export interface IntercityStop extends LatLng {
  label: string;
}

export interface IntercityRoute {
  id: string;
  fromCityId: string;
  toCityId: string;
  distanceKm: number;
  durationMin: number;
  path: LatLng[];
  /** 'straight' = approximate line (no road shape available) */
  pathSource: 'ors' | 'google' | 'straight';
  departurePoint: IntercityStop;
  arrivalPoint: IntercityStop;
}

export interface Departure {
  id: string;
  route: string;
  departureAt: number;
  arrivalAt: number;
  vehicle: { type: IntercityVehicle; make: string; plate: string; seats: number; seatsPerRow: number };
  operator: string;
  farePerSeat: number;
  status: 'scheduled' | 'boarding' | 'departed' | 'arrived' | 'cancelled';
  seatsLeft?: number;
}

export interface Ticket {
  bookingRef: string;
  status: 'confirmed' | 'cancelled';
  seats: number[];
  total: number;
  schedule: Pick<Departure, 'id' | 'departureAt' | 'arrivalAt' | 'status' | 'vehicle' | 'operator'> | null;
  route: Pick<IntercityRoute, 'id' | 'fromCityId' | 'toCityId' | 'departurePoint' | 'arrivalPoint'> | null;
  bookedAt: number | null;
}

export const intercityService = {
  routes: (from?: string, to?: string) =>
    call(api.get<IntercityRoute[]>(`/api/intercity/routes?${[from && `from=${encodeURIComponent(from)}`, to && `to=${encodeURIComponent(to)}`].filter(Boolean).join('&')}`)),
  /** departures on a calendar day (YYYY-MM-DD, Pakistan time) */
  departures: (routeId: string, date: string) => call(api.get<Departure[]>(`/api/intercity/schedules?routeId=${encodeURIComponent(routeId)}&date=${date}`)),
  seatMap: (id: string) => call(api.get<{ schedule: Departure; route: IntercityRoute | null; taken: number[] }>(`/api/intercity/schedules/${encodeURIComponent(id)}`)),
  book: (scheduleId: string, seats: number[]) => call(api.post<{ bookingRef: string; seats: number[]; total: number }>('/api/intercity/bookings', { scheduleId, seats })),
  tickets: () => call(api.get<Ticket[]>('/api/intercity/bookings')),
  cancel: (ref: string) => call(api.post<void>(`/api/intercity/bookings/${encodeURIComponent(ref)}/cancel`)),
};

/** YYYY-MM-DD for a day offset from today, in Pakistan time (the server's calendar) */
export function pkDay(offsetDays = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + offsetDays * 86_400_000));
}
