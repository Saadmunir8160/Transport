import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, type MapStyleElement } from 'react-native-maps';
import { CarTop, Icon, MapPin, categoryIcon, useTheme, type MapMarker } from '@azadmove/ui';
import type { LiveMapProps } from './LiveMap';
import { useGlide } from './glide';

/**
 * Android map drawn by Google Maps (react-native-maps). Used when the APK was
 * built with GOOGLE_MAPS_ANDROID_KEY (see app.config.ts); otherwise LiveMap
 * falls back to the MapLibre / OpenStreetMap map.
 *
 * Google's logo and legal notice must stay visible, so the map's padding keeps
 * them above the bottom sheet.
 */
export function GoogleLiveMap({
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
  const map = useRef<MapView>(null);
  const line = shape?.length ? shape : route;

  const frame = useMemo(() => {
    const pts = fit?.length ? fit : line.length || markers.length ? [...line, ...markers] : places;
    return pts.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  }, [fit, line, markers, places]);

  // re-frame only when the set of points meaningfully changes, not on every GPS tick
  const frameKey = frame.map((p) => `${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`).join('|');
  useEffect(() => {
    if (!frame.length) return;
    if (frame.length === 1) {
      map.current?.animateCamera({ center: frame[0]!, zoom: 15 }, { duration: 400 });
      return;
    }
    map.current?.fitToCoordinates(frame, {
      edgePadding: { top: padding, bottom: padding, left: padding, right: padding },
      animated: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, bottomInset, topInset, padding, recenterKey]);

  const start = frame[0] ?? { latitude: 34.37, longitude: 73.47 }; // Muzaffarabad
  const path = useMemo(() => line.map((p) => ({ latitude: p.lat, longitude: p.lng })), [line]);

  return (
    <View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={name === 'dark' ? DARK : LIGHT}
        initialRegion={{ ...start, latitudeDelta: 0.15, longitudeDelta: 0.15 }}
        mapPadding={{ top: topInset, bottom: bottomInset, left: 0, right: 0 }}
        rotateEnabled={false}
        pitchEnabled={false}
        showsCompass={false}
        showsMyLocationButton={false}
        showsIndoors={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        onRegionChangeComplete={
          onCameraIdle
            ? (region, details) =>
                onCameraIdle({ lat: region.latitude, lng: region.longitude }, Boolean(details?.isGesture))
            : undefined
        }
      >
        {path.length > 1 && (
          <>
            <Polyline coordinates={path} strokeColor={withAlpha(colors.accent, 0.33)} strokeWidth={12} lineCap="round" lineJoin="round" />
            <Polyline coordinates={path} strokeColor={colors.accent} strokeWidth={5} lineCap="round" lineJoin="round" />
          </>
        )}
        {markers.map((m) => (m.kind === 'driver' ? <DriverMarker key={m.id} m={m} /> : <StaticMarker key={m.id} m={m} />))}
      </MapView>
    </View>
  );
}

/** Custom marker views are drawn once, then frozen (Google Maps redraws them as bitmaps). */
function useFreezeAfterDraw() {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 600);
    return () => clearTimeout(t);
  }, []);
  return tracks;
}

function StaticMarker({ m }: { m: MapMarker }) {
  const { colors } = useTheme();
  const tracks = useFreezeAfterDraw();
  const coordinate = { latitude: m.lat, longitude: m.lng };
  if (m.kind === 'pickup' || m.kind === 'dropoff') {
    return (
      <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={tracks}>
        <MapPin size={32} fill={m.kind === 'pickup' ? colors.accent : colors.text} ring={colors.surface} dot={colors.surface} />
      </Marker>
    );
  }
  const body =
    m.kind === 'nearby' ? (
      m.category === 'car' || m.category === 'car_ac' ? (
        <CarTop size={30} body={colors.primary} glass={colors.surface} ring={colors.surface} />
      ) : (
        <View style={[styles.nearby, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
          <Icon name={categoryIcon(m.category)} size={14} tint={colors.primary} />
        </View>
      )
    ) : (
      <View style={[styles.me, { backgroundColor: colors.accent, borderColor: colors.surface }]} />
    );
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks}>
      {body}
    </Marker>
  );
}

function DriverMarker({ m }: { m: MapMarker }) {
  const { colors } = useTheme();
  const pos = useGlide(m.lat, m.lng);
  const tracks = useFreezeAfterDraw();
  return (
    // the car points where it is heading (rotation by the map); grey when the fix is old
    <Marker
      coordinate={{ latitude: pos.lat, longitude: pos.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      rotation={m.heading ?? 0}
      flat
      tracksViewChanges={tracks || Boolean(m.stale)}
    >
      <CarTop size={38} body={m.stale ? colors.textMuted : colors.primary} glass={colors.surface} ring={colors.surface} />
    </Marker>
  );
}

function withAlpha(hex: string, alpha: number) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `#${h}${a}`; // React Native reads #RRGGBBAA
}

// Quiet base map so the route stays the strongest thing on screen: fewer business pins, softer roads.
const LIGHT: MapStyleElement[] = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -60 }, { lightness: 20 }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

const DARK: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1d2128' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa3ad' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d2128' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c323b' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a414c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1720' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

const styles = StyleSheet.create({
  me: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  nearby: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
