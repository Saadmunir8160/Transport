import { describe, expect, it } from 'vitest';
import { generateContours, ridgePath, seededRandom } from './contours';

describe('contours', () => {
  it('is deterministic for the same seed', () => {
    const a = generateContours({ width: 300, height: 600, seed: 11 });
    const b = generateContours({ width: 300, height: 600, seed: 11 });
    expect(a).toEqual(b);
  });

  it('differs between seeds', () => {
    const a = generateContours({ width: 300, height: 600, seed: 1 });
    const b = generateContours({ width: 300, height: 600, seed: 2 });
    expect(a[0]!.d).not.toBe(b[0]!.d);
  });

  it('produces peaks × rings closed paths with positive length', () => {
    const c = generateContours({ width: 400, height: 400, peaks: 2, rings: 5 });
    expect(c).toHaveLength(10);
    for (const ring of c) {
      expect(ring.d.startsWith('M')).toBe(true);
      expect(ring.d.endsWith('Z')).toBe(true);
      expect(ring.length).toBeGreaterThan(0);
    }
  });

  it('outer rings of a hill are longer than inner rings', () => {
    const c = generateContours({ width: 400, height: 400, peaks: 1, rings: 6 });
    for (let i = 1; i < c.length; i++) expect(c[i]!.length).toBeGreaterThan(c[i - 1]!.length);
  });

  it('seeded random stays in [0, 1)', () => {
    const r = seededRandom(42);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('ridge starts and ends on the baseline', () => {
    const d = ridgePath(120, 10, 3);
    expect(d.startsWith('M0 10')).toBe(true);
    expect(d.endsWith('L120 10')).toBe(true);
  });
});
