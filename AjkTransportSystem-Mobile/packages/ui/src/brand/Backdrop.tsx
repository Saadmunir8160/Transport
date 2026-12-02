import { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../providers';
import { generateContours, seededRandom } from './contours';

const fmt = (n: number) => Math.round(n * 10) / 10;

/**
 * A mountain skyline generated from a seed: a smooth ridge with a few sharp
 * peaks, the way the Pir Panjal looks from a valley road. Pure, so the same
 * seed always draws the same skyline.
 */
export function generateRidge(width: number, top: number, bottom: number, seed: number, roughness = 1): string {
  const rand = seededRandom(seed);
  const waves = Array.from({ length: 3 }, (_, i) => ({
    freq: (i + 1) * (1.2 + rand()) * Math.PI * 2,
    phase: rand() * Math.PI * 2,
    amp: 1 / (i + 1.4),
  }));
  const peaks = Array.from({ length: 2 + Math.floor(rand() * 2) }, () => ({ x: rand(), w: 0.05 + rand() * 0.07, h: 0.5 + rand() * 0.5 }));
  const steps = 48;
  const span = bottom - top;
  let d = `M0 ${fmt(bottom)}`;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    let v = 0;
    for (const w of waves) v += Math.sin(u * w.freq + w.phase) * w.amp;
    v = (v + 1.6) / 3.2; // about 0..1
    for (const p of peaks) {
      const dist = Math.abs(u - p.x) / p.w;
      if (dist < 1) v += (1 - dist) * p.h * roughness;
    }
    const y = bottom - Math.min(1, Math.max(0, v * 0.7)) * span;
    d += `L${fmt(u * width)} ${fmt(y)}`;
  }
  return `${d}L${fmt(width)} ${fmt(bottom)}Z`;
}

/** Small stable hash, so each screen title gets its own skyline. */
export function seedFrom(text: string | undefined): number {
  let h = 2166136261;
  for (const ch of text ?? 'ajk') h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100000;
}

/**
 * The app's screen background: a pale sky, three generated ridges of the
 * AJK hills and faint contour lines, fading into the page colour so the
 * content below sits on a calm ground. Decorative only.
 */
export function Backdrop({ seed = 7, height = 300 }: { seed?: number; height?: number }) {
  const { colors, name } = useTheme();
  const { width } = useWindowDimensions();
  const night = name === 'dark';

  const p = night
    ? { sky: '#0B1A2C', far: '#14263B', mid: '#11301F', near: '#0E2A1D', snow: '#B9C8DA', line: colors.contour }
    : { sky: '#DCEFEC', far: '#CCE1D6', mid: '#B5D2C2', near: '#A2C6B1', snow: '#FFFFFF', line: colors.contour };

  const art = useMemo(() => {
    const far = generateRidge(width, height * 0.18, height * 0.78, seed, 1.1);
    const mid = generateRidge(width, height * 0.38, height * 0.9, seed + 11, 0.6);
    const near = generateRidge(width, height * 0.58, height, seed + 23, 0.3);
    const contours = generateContours({ width, height: height * 1.6, peaks: 2, rings: 6, seed: seed + 5 });
    return { far, mid, near, contours };
  }, [width, height, seed]);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { height: height * 1.6 }]}>
      <Svg width={width} height={height * 1.6}>
        <Defs>
          <LinearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.sky} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
          <LinearGradient id="bd-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#bd-sky)" />
        <Path d={art.far} fill={p.far} />
        <Path d={art.mid} fill={p.mid} opacity={0.85} />
        <Path d={art.near} fill={p.near} opacity={0.7} />
        <Rect x={0} y={height * 0.55} width={width} height={height * 0.5} fill="url(#bd-fade)" />
        <Rect x={0} y={height * 1.05} width={width} height={height * 0.6} fill={colors.background} />
        {art.contours.map((c, i) => (
          <Path key={i} d={c.d} fill="none" stroke={p.line} strokeOpacity={night ? 0.1 : 0.06} strokeWidth={1} />
        ))}
      </Svg>
    </View>
  );
}
