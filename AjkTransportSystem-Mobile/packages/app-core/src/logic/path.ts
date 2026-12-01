import { bearingDeg, haversineKm, type LatLng } from '@azadmove/shared';

/** Total length of a polyline in km. */
export function pathLengthKm(path: readonly LatLng[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) km += haversineKm(path[i - 1]!, path[i]!);
  return km;
}

/**
 * The point a fraction t (0..1) of the way along a polyline, with the
 * heading of the segment it is on. Used to move the preview driver and,
 * later, to place a marker between two real GPS pings.
 */
export function pointAlong(path: readonly LatLng[], t: number): LatLng & { heading: number } {
  if (path.length === 0) throw new Error('empty path');
  if (path.length === 1 || t <= 0) {
    const h = path.length > 1 ? bearingDeg(path[0]!, path[1]!) : 0;
    return { ...path[0]!, heading: h };
  }
  const total = pathLengthKm(path);
  let target = Math.min(1, t) * total;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const seg = haversineKm(a, b);
    if (target <= seg || i === path.length - 1) {
      const f = seg === 0 ? 1 : Math.min(1, target / seg);
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, heading: bearingDeg(a, b) };
    }
    target -= seg;
  }
  const last = path[path.length - 1]!;
  return { ...last, heading: 0 };
}

/** 4-digit trip PIN; never starts with 0 so it can't lose a digit when read aloud. */
export function makePin(random: () => number = Math.random): string {
  return String(1000 + Math.floor(random() * 9000));
}
