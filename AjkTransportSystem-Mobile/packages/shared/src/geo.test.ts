import { describe, expect, it } from 'vitest';
import { bearingDeg, haversineKm } from './geo';

describe('haversineKm', () => {
  it('matches the known London–Paris distance (≈343.5 km)', () => {
    const km = haversineKm({ lat: 51.5074, lng: -0.1278 }, { lat: 48.8566, lng: 2.3522 });
    expect(km).toBeGreaterThan(342.5);
    expect(km).toBeLessThan(344.5);
  });

  it('one degree of longitude on the equator is ≈111.19 km', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111.19, 1);
  });

  it('Muzaffarabad → Mirpur straight line is ≈138 km', () => {
    const km = haversineKm({ lat: 34.37, lng: 73.4711 }, { lat: 33.1478, lng: 73.7519 });
    expect(km).toBeGreaterThan(136);
    expect(km).toBeLessThan(141);
  });

  it('is symmetric and zero for the same point', () => {
    const a = { lat: 34.37, lng: 73.47 };
    const b = { lat: 33.85, lng: 73.76 };
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
    expect(haversineKm(a, a)).toBe(0);
  });
});

describe('bearingDeg', () => {
  it('points north and east correctly', () => {
    expect(bearingDeg({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(0, 5);
    expect(bearingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(90, 5);
  });
});
