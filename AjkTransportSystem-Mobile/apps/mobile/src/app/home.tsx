import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { LatLng } from '@azadmove/shared';
import {
  Button,
  Card,
  DraggableSheet,
  Icon,
  IconButton,
  PressableScale,
  Segmented,
  StatusPill,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
  type MapMarker,
} from '@azadmove/ui';
import { LiveMap, screenFor, useOffline } from '@azadmove/app-core';
import { MainNav } from '@/components/MainNav';
import { MapTopBar } from '@/components/MapTopBar';
import { RoutePanel } from '@/components/RoutePanel';
import { cityName, cityService, type NearbyDriver } from '@/services/cities';
import { useCities } from '@/state/city';
import { useDraft } from '@/state/draft';
import {
  nearestPlace,
  useCurrentLocation,
  useFeatures,
  useNetwork,
  useSavedPlaces,
} from '@/state/hooks';
import { hasActiveRide, useRide } from '@/state/ride';

const NEARBY_EVERY_MS = 15_000;

/** Real available drivers around a point, refreshed every 15 s while the screen is open. */
function useNearbyDrivers(at: LatLng | null, enabled: boolean) {
  // tagged with the point it answers, so a reply for an old pickup is never shown
  const [result, setResult] = useState<{ key: string; list: NearbyDriver[] | null }>({
    key: '',
    list: null,
  });
  const lat = at ? Math.round(at.lat * 500) / 500 : null; // ~200 m: don't refetch on GPS jitter
  const lng = at ? Math.round(at.lng * 500) / 500 : null;
  const key = enabled && lat !== null && lng !== null ? `${lat},${lng}` : '';
  useEffect(() => {
    if (!enabled || lat === null || lng === null) return;
    let alive = true;
    const k = `${lat},${lng}`;
    const load = () =>
      cityService.nearby({ lat, lng }).then(
        (l) => alive && setResult({ key: k, list: l }),
        () => alive && setResult({ key: k, list: null }) // unknown, not "zero drivers"
      );
    void load();
    const timer = setInterval(load, NEARBY_EVERY_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled, lat, lng]);
  return key && result.key === key ? result.list : null;
}

/**
 * Home, map first: the street map fills the screen with the real drivers
 * available around you; the sheet below holds "Where to?", the pickup, saved
 * places and the active ride. Drag the sheet down to see more of the map.
 */
export default function HomeScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const location = useCurrentLocation();
  const offline = useOffline();
  const { data: network } = useNetwork();
  const saved = useSavedPlaces();
  const draft = useDraft();
  const { ride } = useRide();
  const { city } = useCities();
  const features = useFeatures();
  const [sheetH, setSheetH] = useState(height * 0.45);
  const [recenter, setRecenter] = useState(0);

  const near =
    location.status === 'ok' && network ? nearestPlace(network.places, location.coords) : undefined;

  // default the pickup to the phone's position
  useEffect(() => {
    if (location.status === 'ok' && !draft.pickup) {
      draft.setPickup({
        label: t('places.currentLocation'),
        sublabel: near
          ? t('places.nearMe', { place: lang === 'ur' ? near.name.ur : near.name.en })
          : undefined,
        ...location.coords,
      });
    }
  }, [location, draft, near, t, lang]);

  const localRides = !city || (city.enabled && city.services.local);
  const me = location.status === 'ok' ? location.coords : null;
  const around = draft.pickup ? { lat: draft.pickup.lat, lng: draft.pickup.lng } : me;
  const nearby = useNearbyDrivers(around, localRides && !offline);

  const markers: MapMarker[] = useMemo(
    () => [
      ...(nearby ?? []).map((d, i) => ({
        id: `n${i}`,
        kind: 'nearby' as const,
        lat: d.lat,
        lng: d.lng,
        category: d.category,
      })),
      ...(me ? [{ id: 'me', kind: 'me' as const, ...me }] : []),
    ],
    [nearby, me]
  );
  // frame the phone's position (or the city) - not the moving drivers, so the map doesn't jump every refresh
  const focus = me ?? city?.center ?? null;
  const fit = useMemo(() => (focus ? [focus] : undefined), [focus?.lat, focus?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const goDropoff = () => router.push({ pathname: '/search', params: { field: 'dropoff' } });

  const nearbyLabel =
    nearby === null
      ? null
      : nearby.length === 0
        ? t('map.noDriversNearby')
        : nearby.length === 1
          ? t('map.oneDriverNearby')
          : t('map.driversNearby', { n: nearby.length });

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        topInset={insets.top + (localRides ? 190 : 64)}
        bottomInset={sheetH}
        padding={32}
        places={network?.places}
        segments={network?.segments}
        markers={markers}
        fit={fit}
        recenterKey={recenter}
      />

      {/* menu, city and alerts, then the pickup / destination card, floating over the map */}
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <MapTopBar />
        {localRides && (
          <RoutePanel
            pickup={{
              title: draft.pickup
                ? draft.pickup.sublabel && draft.pickup.label === t('places.currentLocation')
                  ? draft.pickup.sublabel
                  : draft.pickup.label
                : null,
              placeholder: location.status === 'checking' ? t('home.locating') : t('home.choosePickup'),
              onPress: () => router.push({ pathname: '/search', params: { field: 'pickup' } }),
            }}
            dropoff={{ title: null, placeholder: t('home.whereTo'), onPress: goDropoff }}
            action={{
              icon: 'pin',
              label: t('pick.onMap'),
              onPress: () => router.push({ pathname: '/pick', params: { field: 'dropoff' } }),
            }}
          />
        )}
      </View>

      <View style={[styles.mapButtons, { bottom: sheetH + spacing.md }]}>
        {nearbyLabel && localRides && (
          <StatusPill tone={nearby?.length ? 'live' : 'neutral'} icon="car" label={nearbyLabel} />
        )}
        <View style={{ flex: 1 }} />
        <IconButton
          icon="locate"
          accessibilityLabel={t('map.recenter')}
          onPress={() => {
            location.refresh();
            setRecenter((n) => n + 1);
          }}
        />
      </View>

      <DraggableSheet
        peek={170 + insets.bottom}
        onVisibleHeight={setSheetH}
        footer={<MainNav active="home" />}
      >
        <ScrollView
          contentContainerStyle={{ gap: spacing.md }}
          style={{ maxHeight: height * 0.5 }}
          bounces={false}
        >
          {hasActiveRide(ride) && (
            <Card tone="accent">
              <View style={styles.row}>
                <Icon name="navigate" color="primary" />
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {t('home.activeRide')}
                </Text>
                <Button
                  label={t('home.viewRide')}
                  size="md"
                  onPress={() => router.push(`/${screenFor(ride!.status)}` as '/trip')}
                />
              </View>
            </Card>
          )}

          {/* intercity seat booking appears once the server switches the feature on */}
          {features.intercity && (
            <Segmented
              value="local"
              onChange={(v) => v === 'intercity' && router.push('/intercity')}
              options={[
                { value: 'local', label: t('booking.localRide'), icon: 'car' },
                { value: 'intercity', label: t('booking.intercity'), icon: 'route' },
              ]}
            />
          )}

          {!localRides && city && (
            <StatusPill
              tone="warning"
              icon="ridge"
              label={t('city.notInService', { city: cityName(city, lang) })}
            />
          )}

          {saved.list.length > 0 && localRides && (
            <View style={{ gap: spacing.sm }}>
              <Text variant="overline" color="textMuted">
                {t('home.saved')}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm }}
              >
                {saved.list.map((p) => (
                  <PressableScale
                    key={p.key}
                    haptic
                    onPress={() => {
                      draft.setDropoff(p);
                      router.push(
                        draft.pickup
                          ? '/quote'
                          : { pathname: '/search', params: { field: 'pickup' } }
                      );
                    }}
                    style={[
                      styles.chip,
                      { borderColor: colors.border, backgroundColor: colors.surface },
                    ]}
                  >
                    <Icon name={p.key === 'home' ? 'home' : 'pin'} size={18} />
                    <Text variant="label">{p.label}</Text>
                  </PressableScale>
                ))}
              </ScrollView>
            </View>
          )}

          {location.status === 'denied' && (
            <StatusPill tone="warning" icon="locate" label={t('map.gpsDenied')} />
          )}
          {location.status === 'unavailable' && (
            <StatusPill tone="warning" icon="locate" label={t('map.gpsUnavailable')} />
          )}
          {offline && <StatusPill tone="warning" label={t('network.offline')} />}
        </ScrollView>
      </DraggableSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: { position: 'absolute', start: spacing.lg, end: spacing.lg, gap: spacing.md },
  mapButtons: {
    position: 'absolute',
    start: spacing.lg,
    end: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
