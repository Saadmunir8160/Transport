import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type LngLatBounds,
} from '@maplibre/maplibre-react-native';
import { CarTop, Icon, MapPin, categoryIcon, useTheme, type MapMarker } from '@azadmove/ui';
import type { LiveMapProps } from './LiveMap';

export type { LiveMapProps } from './LiveMap';

/**
 * Android map: a real street map of OpenStreetMap data, drawn by MapLibre with
 * OpenFreeMap's free vector tiles (no API key, no billing). MapLibre adds the
 * required "© OpenMapTiles, data from OpenStreetMap" attribution itself.
 *
 * On top: the route (Dijkstra path, or the road-shaped line when the server
 * has one), pickup / drop-off pins and the live driver marker.
 */
const STYLE = {
  // muted light map so the emerald route stays the strongest thing on screen
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

export function LiveMap({
  width,
  height,
  route = [],
  shape,
  markers = [],
  fit,
  places = [],
  bottomInset = 0,
  topInset = 0,
  padding = 48,
  onCameraIdle,
  recenterKey = 0,
}: LiveMapProps) {
  const { colors, name } = useTheme();
  const camera = useRef<CameraRef>(null);
  const line = shape?.length ? shape : route;

  const frame = useMemo(() => {
    const pts = fit?.length ? fit : line.length || markers.length ? [...line, ...markers] : places;
    return pts.map((p) => [p.lng, p.lat] as [number, number]);
  }, [fit, line, markers, places]);

  // re-frame only when the set of points meaningfully changes, not on every GPS tick
  const frameKey = frame.map(([lng, lat]) => `${lat.toFixed(3)},${lng.toFixed(3)}`).join('|');
  useEffect(() => {
    if (!frame.length) return;
    const pad = {
      top: topInset + padding,
      bottom: bottomInset + padding,
      left: padding,
      right: padding,
    };
    if (frame.length === 1) {
      camera.current?.easeTo({ center: frame[0]!, zoom: 14, padding: pad, duration: 400 });
      return;
    }
    const lngs = frame.map((p) => p[0]);
    const lats = frame.map((p) => p[1]);
    const bounds: LngLatBounds = [
      Math.min(...lngs),
      Math.min(...lats),
      Math.max(...lngs),
      Math.max(...lats),
    ];
    camera.current?.fitBounds(bounds, { padding: pad, duration: 500 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, bottomInset, topInset, padding, recenterKey]);

  const start = frame[0] ?? ([73.47, 34.37] as [number, number]); // Muzaffarabad
  const routeData = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: line.map((p) => [p.lng, p.lat]) },
    }),
    [line]
  );

  return (
    <View
      style={{ width, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={name === 'dark' ? STYLE.dark : STYLE.light}
        contentInset={{ top: topInset, bottom: bottomInset, left: 0, right: 0 }}
        logo={false}
        attribution
        attributionPosition={{ bottom: bottomInset + 8, right: 8 }}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        onRegionDidChange={
          onCameraIdle
            ? (e) => {
                const [lng, lat] = e.nativeEvent.center;
                onCameraIdle({ lat, lng }, e.nativeEvent.userInteraction);
              }
            : undefined
        }
      >
        <Camera ref={camera} initialViewState={{ center: start, zoom: 11 }} />
        {line.length > 1 && (
          <GeoJSONSource id="route" data={routeData}>
            <Layer
              id="route-halo"
              type="line"
              paint={{ 'line-color': colors.accent, 'line-opacity': 0.33, 'line-width': 12 }}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            />
            <Layer
              id="route-line"
              type="line"
              paint={{ 'line-color': colors.accent, 'line-width': 5 }}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            />
          </GeoJSONSource>
        )}
        {markers.map((m) =>
          m.kind === 'driver' ? (
            <DriverMarker key={m.id} m={m} />
          ) : (
            <StaticMarker key={m.id} m={m} />
          )
        )}
      </Map>
    </View>
  );
}

function StaticMarker({ m }: { m: MapMarker }) {
  const { colors } = useTheme();
  // pickup and destination are teardrop pins whose tip touches the point
  if (m.kind === 'pickup' || m.kind === 'dropoff') {
    return (
      <Marker lngLat={[m.lng, m.lat]} anchor="bottom">
        <MapPin
          size={32}
          fill={m.kind === 'pickup' ? colors.accent : colors.text}
          ring={colors.surface}
          dot={colors.surface}
        />
      </Marker>
    );
  }
  const body =
    m.kind === 'nearby' ? (
      // nearby drivers: a car for cars, the category icon in a disc for bikes and rickshaws
      m.category === 'car' || m.category === 'car_ac' ? (
        <CarTop size={30} body={colors.primary} glass={colors.surface} ring={colors.surface} />
      ) : (
        <View
          style={[styles.nearby, { backgroundColor: colors.surface, borderColor: colors.primary }]}
        >
          <Icon name={categoryIcon(m.category)} size={14} tint={colors.primary} />
        </View>
      )
    ) : (
      <View style={[styles.me, { backgroundColor: colors.accent, borderColor: colors.surface }]} />
    );
  return (
    <Marker lngLat={[m.lng, m.lat]} anchor="center">
      {body}
    </Marker>
  );
}

const GLIDE_MS = 900;

/**
 * Glides between real GPS fixes (900 ms) instead of jumping, and never moves
 * past the last real fix. A stale fix (> 20 s) is drawn grey (§10).
 */
function useGlide(lat: number, lng: number) {
  const [pos, setPos] = useState({ lat, lng });
  const from = useRef(pos);
  useEffect(() => {
    const a = from.current;
    const started = Date.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - started) / GLIDE_MS);
      const next = { lat: a.lat + (lat - a.lat) * t, lng: a.lng + (lng - a.lng) * t };
      from.current = next;
      setPos(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lat, lng]);
  return pos;
}

function DriverMarker({ m }: { m: MapMarker }) {
  const { colors } = useTheme();
  const pos = useGlide(m.lat, m.lng);
  return (
    <Marker lngLat={[pos.lng, pos.lat]} anchor="center">
      {/* the car points where it is heading; grey when the fix is old */}
      <View style={{ transform: [{ rotate: `${m.heading ?? 0}deg` }] }}>
        <CarTop
          size={38}
          body={m.stale ? colors.textMuted : colors.primary}
          glass={colors.surface}
          ring={colors.surface}
        />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  me: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  nearby: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
