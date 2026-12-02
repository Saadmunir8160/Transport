import { describe, expect, it } from 'vitest';
import { fitProjection } from './projection';

describe('fitProjection', () => {
  const pts = [
    { lat: 34.37, lng: 73.47 },
    { lat: 33.15, lng: 73.75 },
  ];

  it('keeps every point inside the padded box', () => {
    const p = fitProjection(pts, 400, 800, 40);
    for (const pt of pts) {
      const { x, y } = p.toXY(pt);
      expect(x).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(x).toBeLessThanOrEqual(360 + 1e-6);
      expect(y).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(y).toBeLessThanOrEqual(760 + 1e-6);
    }
  });

  it('puts north at the top', () => {
    const p = fitProjection(pts, 400, 800);
    expect(p.toXY(pts[0]!).y).toBeLessThan(p.toXY(pts[1]!).y);
  });

  it('toLatLng inverts toXY', () => {
    const p = fitProjection(pts, 400, 800);
    const pt = { lat: 33.8578, lng: 73.7604 };
    const { x, y } = p.toXY(pt);
    const back = p.toLatLng(x, y);
    expect(back.lat).toBeCloseTo(pt.lat, 9);
    expect(back.lng).toBeCloseTo(pt.lng, 9);
  });

  it('handles a single point without dividing by zero', () => {
    const p = fitProjection([{ lat: 34, lng: 73 }], 300, 300);
    const { x, y } = p.toXY({ lat: 34, lng: 73 });
    expect(x).toBeCloseTo(150);
    expect(y).toBeCloseTo(150);
    expect(Number.isFinite(p.scale)).toBe(true);
  });
});
