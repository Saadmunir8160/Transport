import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useLocale, useTheme } from '../providers';
import { fontFamily } from '../tokens';
import { Icon } from '../icons/Icon';
import { fitProjection, type Pt } from './projection';

export interface MapPlace extends Pt {
  id: string;
  name: { en: string; ur: string };
  kind: string;
}

export interface MapMarker extends Pt {
  id: string;
  /** `nearby`: an available driver near the passenger (rounded position, no identity) */
  kind: 'pickup' | 'dropoff' | 'driver' | 'me' | 'nearby';
  heading?: number;
  /** GPS older than 20 s: drawn greyed, never as live */
  stale?: boolean;
  /** vehicle type, for `nearby` markers */
  category?: 'bike' | 'rickshaw' | 'car' | 'car_ac';
}

/** icon for a ride category, shared by the map markers */
export const categoryIcon = (c?: MapMarker['category']) => (c === 'bike' ? 'bike' : c === 'rickshaw' ? 'rickshaw' : c === 'car_ac' ? 'carAc' : 'car') as 'bike' | 'rickshaw' | 'car' | 'carAc';

export interface RouteMapProps {
  width: number;
  height: number;
  places?: readonly MapPlace[];
  segments?: readonly { id: string; from: string; to: string }[];
  route?: readonly Pt[];
  markers?: readonly MapMarker[];
  /** points to frame; defaults to route + markers, then the whole network */
  fit?: readonly Pt[];
  padding?: number;
  /** extra empty space at the bottom (e.g. under a bottom sheet) */
  bottomInset?: number;
  /** extra empty space at the top (e.g. under floating buttons) */
  topInset?: number;
}

const LABEL_KINDS = new Set(['city', 'town', 'tourist', 'adda', 'education', 'hospital']);

/**
 * Route map drawn from our own road network (Phase 4). Shows the roads of
 * the AJK graph, the Dijkstra route and live markers. Phase 7 puts Google
 * Maps tiles underneath / in place of this view; the props stay the same.
 */
export function RouteMap({
  width,
  height,
  places = [],
  segments = [],
  route = [],
  markers = [],
  fit,
  padding = 48,
  bottomInset = 0,
  topInset = 0,
}: RouteMapProps) {
  const { colors } = useTheme();
  const { lang } = useLocale();
  const drawH = Math.max(120, height - bottomInset);

  const proj = useMemo(() => {
    const frame = fit?.length ? fit : route.length || markers.length ? [...route, ...markers] : places;
    const inner = fitProjection(frame, width, Math.max(120, drawH - topInset), padding);
    return { ...inner, toXY: (p: { lat: number; lng: number }) => {
      const xy = inner.toXY(p);
      return { x: xy.x, y: xy.y + topInset };
    } };
  }, [fit, route, markers, places, width, drawH, padding, topInset]);

  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const roads = useMemo(
    () =>
      segments
        .map((s) => {
          const a = byId.get(s.from);
          const b = byId.get(s.to);
          if (!a || !b) return null;
          const pa = proj.toXY(a);
          const pb = proj.toXY(b);
          return `M${pa.x.toFixed(1)} ${pa.y.toFixed(1)}L${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`;
        })
        .filter(Boolean)
        .join(''),
    [segments, byId, proj]
  );

  const routeD = useMemo(
    () => route.map((p, i) => `${i ? 'L' : 'M'}${proj.toXY(p).x.toFixed(1)} ${proj.toXY(p).y.toFixed(1)}`).join(''),
    [route, proj]
  );

  // greedy label placement: skip a label if it would sit on top of another
  const labels = useMemo(() => {
    const placed: { x: number; y: number }[] = [];
    const out: { id: string; x: number; y: number; text: string }[] = [];
    const ordered = [...places].sort((a, b) => (a.kind === 'city' ? -1 : 0) - (b.kind === 'city' ? -1 : 0));
    for (const p of ordered) {
      if (!LABEL_KINDS.has(p.kind)) continue;
      const { x, y } = proj.toXY(p);
      if (x < 8 || x > width - 8 || y < 16 || y > drawH - 8) continue;
      if (placed.some((q) => Math.abs(q.x - x) < 90 && Math.abs(q.y - y) < 26)) continue;
      placed.push({ x, y });
      out.push({ id: p.id, x, y, text: lang === 'ur' ? p.name.ur : p.name.en });
    }
    return out;
  }, [places, proj, width, drawH, lang]);

  return (
    <View style={{ width, height, backgroundColor: colors.mapLand, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        {/* roads drawn like a street map: a soft casing with the road on top */}
        {roads ? <Path d={roads} stroke={colors.borderStrong} strokeOpacity={0.7} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        {roads ? <Path d={roads} stroke={colors.mapRoad} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        {places.map((p) => {
          const { x, y } = proj.toXY(p);
          if (x < -10 || x > width + 10 || y < -10 || y > height + 10) return null;
          return <Circle key={p.id} cx={x} cy={y} r={p.kind === 'city' ? 3.5 : 2.5} fill={colors.mapRoad} stroke={colors.mapLabel} strokeWidth={1.2} />;
        })}
        {/* a halo in the land colour first, then the label, so names stay readable across roads */}
        {labels.map((l) => (
          <SvgText
            key={`${l.id}-halo`}
            x={l.x}
            y={l.y - 9}
            fontSize={11}
            fontFamily={lang === 'ur' ? fontFamily.urdu : fontFamily.bodyMedium}
            fill={colors.mapLand}
            stroke={colors.mapLand}
            strokeWidth={3}
            strokeLinejoin="round"
            textAnchor="middle">
            {l.text}
          </SvgText>
        ))}
        {labels.map((l) => (
          <SvgText
            key={l.id}
            x={l.x}
            y={l.y - 9}
            fontSize={11}
            fontFamily={lang === 'ur' ? fontFamily.urdu : fontFamily.bodyMedium}
            fill={colors.mapLabel}
            textAnchor="middle">
            {l.text}
          </SvgText>
        ))}
        {routeD ? (
          <>
            <Path d={routeD} stroke={colors.accent} strokeOpacity={0.24} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={routeD} stroke={colors.accent} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        ) : null}
      </Svg>
      {markers.map((m) => (
        <Marker key={m.id} marker={m} pos={proj.toXY(m)} />
      ))}
    </View>
  );
}

const SIZE = 34;

function Marker({ marker, pos }: { marker: MapMarker; pos: { x: number; y: number } }) {
  const { colors } = useTheme();
  const x = useSharedValue(pos.x);
  const y = useSharedValue(pos.y);
  const heading = useSharedValue(marker.heading ?? 0);

  // glide between GPS updates instead of jumping (never extrapolates past the last real point)
  useEffect(() => {
    const cfg = { duration: 900, easing: Easing.linear };
    x.value = withTiming(pos.x, cfg);
    y.value = withTiming(pos.y, cfg);
    heading.value = withTiming(marker.heading ?? 0, { duration: 300 });
  }, [pos.x, pos.y, marker.heading, x, y, heading]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value - SIZE / 2 }, { translateY: y.value - SIZE / 2 }],
  }));
  const rotate = useAnimatedStyle(() => ({ transform: [{ rotate: `${heading.value}deg` }] }));

  let body;
  if (marker.kind === 'driver') {
    body = (
      <Animated.View style={[styles.driver, { backgroundColor: marker.stale ? colors.textMuted : colors.primary, borderColor: colors.surface }, rotate]}>
        <Icon name="navigate" size={18} tint={colors.textOnPrimary} />
      </Animated.View>
    );
  } else if (marker.kind === 'pickup') {
    body = <View style={[styles.pickup, { borderColor: colors.primary, backgroundColor: colors.surface }]}><View style={[styles.dot, { backgroundColor: colors.primary }]} /></View>;
  } else if (marker.kind === 'dropoff') {
    body = (
      <View style={[styles.drop, { backgroundColor: colors.primary }]}>
        <Icon name="dropoff" size={16} tint={colors.textOnPrimary} />
      </View>
    );
  } else if (marker.kind === 'nearby') {
    body = (
      <View style={[styles.nearby, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
        <Icon name={categoryIcon(marker.category)} size={14} tint={colors.primary} />
      </View>
    );
  } else {
    body = <View style={[styles.me, { backgroundColor: colors.accent, borderColor: colors.surface }]} />;
  }

  return <Animated.View style={[styles.marker, style]}>{body}</Animated.View>;
}

const styles = StyleSheet.create({
  marker: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  driver: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pickup: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  drop: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  me: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  nearby: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
