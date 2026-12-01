// Generates topographic contour lines - the one landscape reference in the
// brand. Deterministic (seeded) so a screen looks the same every time it
// renders, and pure so it can be unit-tested and reused by the admin web.

export interface Contour {
  d: string;
  length: number;
}

export interface ContourOptions {
  width: number;
  height: number;
  /** number of hills */
  peaks?: number;
  /** rings per hill */
  rings?: number;
  /** gap between rings */
  step?: number;
  seed?: number;
}

/** small, fast seeded PRNG (mulberry32) */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINTS = 72;
const fmt = (n: number) => Math.round(n * 10) / 10;

/** closed, smooth path through points using quadratic curves between midpoints */
function smoothClosedPath(pts: [number, number][]): string {
  const n = pts.length;
  const mid = (i: number): [number, number] => {
    const a = pts[i % n]!;
    const b = pts[(i + 1) % n]!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const start = mid(0);
  let d = `M${fmt(start[0])} ${fmt(start[1])}`;
  for (let i = 1; i <= n; i++) {
    const c = pts[i % n]!;
    const m = mid(i);
    d += `Q${fmt(c[0])} ${fmt(c[1])} ${fmt(m[0])} ${fmt(m[1])}`;
  }
  return `${d}Z`;
}

function polylineLength(pts: [number, number][]): number {
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

export function generateContours({
  width,
  height,
  peaks = 3,
  rings = 7,
  step,
  seed = 7,
}: ContourOptions): Contour[] {
  const rand = seededRandom(seed);
  const gap = step ?? Math.min(width, height) / 14;
  const out: Contour[] = [];

  for (let p = 0; p < peaks; p++) {
    const cx = width * (0.1 + rand() * 0.8);
    const cy = height * (0.1 + rand() * 0.8);
    const r0 = gap * (0.6 + rand());
    // a few low-frequency waves give each hill its own irregular outline;
    // they are shared by all rings of the hill so the rings nest like real
    // contour lines instead of crossing each other
    const waves = [2, 3, 5].map((f, i) => ({
      f,
      amp: [0.16, 0.09, 0.04][i]! * (0.6 + rand() * 0.8),
      phase: rand() * Math.PI * 2,
    }));
    const stretch = 0.75 + rand() * 0.5;

    for (let r = 0; r < rings; r++) {
      const radius = r0 + r * gap;
      const drift = (rand() - 0.5) * 0.04;
      const pts: [number, number][] = [];
      for (let i = 0; i < POINTS; i++) {
        const th = (i / POINTS) * Math.PI * 2;
        let k = 1 + drift * Math.sin(th * 4);
        for (const w of waves) k += w.amp * Math.sin(w.f * th + w.phase);
        pts.push([cx + Math.cos(th) * radius * k, cy + Math.sin(th) * radius * k * stretch]);
      }
      out.push({ d: smoothClosedPath(pts), length: polylineLength(pts) });
    }
  }
  return out;
}

/** a ridge line (mountain silhouette) across a width - used for dividers/handles */
export function ridgePath(width: number, height: number, peaks = 4, seed = 3): string {
  const rand = seededRandom(seed);
  const seg = width / (peaks * 2);
  let d = `M0 ${height}`;
  for (let i = 0; i < peaks * 2; i++) {
    const x = seg * (i + 1);
    const y = i % 2 === 0 ? height * (0.05 + rand() * 0.35) : height * (0.55 + rand() * 0.3);
    d += `L${fmt(x)} ${fmt(i === peaks * 2 - 1 ? height : y)}`;
  }
  return d;
}
