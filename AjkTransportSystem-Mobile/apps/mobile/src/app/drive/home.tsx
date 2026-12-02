import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { formatDistanceKm, formatMinutes, formatPKR } from '@azadmove/i18n';
import { useNetwork, LiveMap } from '@azadmove/app-core';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  CountdownRing,
  DraggableSheet,
  IconButton,
  ListRow,
  RiverRoute,
  StatusPill,
  Text,
  Toggle,
  radius,
  spacing,
  useLocale,
  useTheme,
  type MapMarker,
} from '@azadmove/ui';
import { DriverNav } from '@/driver/components/DriverNav';
import { driverOnly } from '@/driver/components/DriverOnly';
import { RequestCard } from '@/driver/components/RequestCard';
import { api } from '@/lib/api';
import { useSession } from '@/driver/session';
import { summariseEarnings } from '@/driver/logic/rules';
import { driverService } from '@/driver/services';
import { useDuty } from '@/driver/state/duty';

/** a GPS fix older than this is shown grey, with a warning (§10) */
const GPS_STALE_MS = 30_000;

/**
 * Driver home, map first: the car on a full-screen street map, the online
 * switch and today's figures in a sheet that drags down. A ride offer draws
 * the pickup, destination and route on the map while the driver decides.
 */
export default driverOnly(DriverHome);

function DriverHome() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const duty = useDuty();
  const { data: network } = useNetwork(api);
  const driver = useSession().session?.driver;
  // today's figures plus every completed (paid) trip on record - all from the server
  const [summary, setSummary] = useState({ total: 0, trips: 0, all: 0 });
  const [left, setLeft] = useState(0);

  useFocusEffect(
    useCallback(() => {
      driverService
        .earnings()
        .then((e) => {
          const s = summariseEarnings(e, Date.now());
          setSummary({ total: s.today.total, trips: s.today.trips, all: s.all.trips });
        })
        .catch(() => {});
    }, [])
  );

  // seconds left on the current offer
  useEffect(() => {
    if (!duty.offer) return;
    const offer = duty.offer;
    const tick = () => setLeft(Math.max(0, Math.ceil((offer.expiresAt - Date.now()) / 1000)));
    const id = setInterval(tick, 250);
    tick();
    return () => clearInterval(id);
  }, [duty.offer]);

  // an accepted offer opens the trip screen - once per trip, not on every GPS update
  const openedFor = useRef<string | null>(null);
  const activeTripId =
    duty.trip && ['accepted', 'arrived', 'in_progress'].includes(duty.trip.status)
      ? duty.trip.id
      : null;
  useEffect(() => {
    if (activeTripId && openedFor.current !== activeTripId) {
      openedFor.current = activeTripId;
      router.push('/drive/trip');
    }
  }, [activeTripId]);

  // GPS freshness, checked every 5 s: an old fix is never shown as live
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!duty.online) return;
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [duty.online]);
  const pos = duty.position;
  const gpsStale = duty.online && (!pos || now - pos.at > GPS_STALE_MS);

  const offer = duty.offer;
  const [sheetH, setSheetH] = useState(height * 0.45);
  const [recenter, setRecenter] = useState(0);

  // the ride on the map: a fixed-fare offer, or the newest request in offers mode
  const request = duty.requests[0];
  const preview = offer
    ? { id: offer.id, pickup: offer.pickup, dropoff: offer.dropoff, path: offer.route.path }
    : request
      ? {
          id: request.id,
          pickup: request.pickup,
          dropoff: request.dropoff,
          path: request.route.path,
        }
      : null;

  // with an offer: the pickup, the destination and the trip route on the map, framed with the car
  const markers: MapMarker[] = [
    ...(preview
      ? [
          { id: 'p', kind: 'pickup' as const, lat: preview.pickup.lat, lng: preview.pickup.lng },
          { id: 'd', kind: 'dropoff' as const, lat: preview.dropoff.lat, lng: preview.dropoff.lng },
        ]
      : []),
    ...(pos
      ? [
          {
            id: 'me',
            kind: 'driver' as const,
            lat: pos.lat,
            lng: pos.lng,
            heading: pos.heading,
            stale: gpsStale,
          },
        ]
      : []),
  ];
  const fit = useMemo(
    () =>
      preview ? [...(pos ? [pos] : []), preview.pickup, preview.dropoff] : pos ? [pos] : undefined,
    // re-frame when the offer changes or the car moves noticeably, not on every GPS tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preview?.id, pos && Math.round(pos.lat * 200), pos && Math.round(pos.lng * 200)]
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        bottomInset={offer ? height * 0.55 : sheetH}
        topInset={insets.top + 56}
        padding={32}
        places={network?.places}
        segments={network?.segments}
        route={preview?.path}
        markers={markers}
        fit={fit}
        recenterKey={recenter}
      />

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <View
          style={[
            styles.statusChip,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              shadowColor: colors.shadow,
            },
          ]}
        >
          <StatusPill
            tone={duty.online ? 'live' : 'neutral'}
            label={duty.online ? t('driver.youAreOnline') : t('driver.youAreOffline')}
          />
        </View>
        <View style={{ flex: 1 }} />
        <IconButton
          icon="locate"
          accessibilityLabel={t('map.recenter')}
          onPress={() => setRecenter((n) => n + 1)}
        />
      </View>
      {gpsStale && (
        <View style={[styles.banner, { top: insets.top + 64 }]} accessibilityLiveRegion="polite">
          <StatusPill tone="warning" icon="locate" label={t('driver.locationUnavailable')} />
        </View>
      )}

      <DraggableSheet
        peek={200 + insets.bottom}
        onVisibleHeight={setSheetH}
        footer={<DriverNav active="home" />}
      >
        <ScrollView
          contentContainerStyle={{ gap: spacing.md }}
          style={{ maxHeight: height * 0.5 }}
          bounces={false}
        >
          {/* driver panel: who, status and the online switch */}
          <View style={styles.row}>
            <Avatar name={driver?.name ?? ''} size={54} tone="primary" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading" numberOfLines={1}>
                {driver?.name}
              </Text>
              <View style={[styles.row, { gap: spacing.xs }]}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: duty.online ? colors.accent : colors.textMuted },
                  ]}
                />
                <Text
                  variant="caption"
                  style={{
                    color: duty.online ? colors.accent : colors.textMuted,
                    fontWeight: '500',
                  }}
                >
                  {duty.online ? t('panel.online') : t('panel.offline')}
                </Text>
              </View>
            </View>
          </View>

          <View
            style={[
              styles.switchRow,
              {
                backgroundColor: duty.online ? colors.accentSoft : colors.surfaceSunken,
                borderColor: duty.online ? colors.accent : colors.border,
              },
            ]}
          >
            <Text
              variant="bodyStrong"
              style={{ flex: 1, color: duty.online ? colors.primary : colors.text }}
            >
              {duty.online ? t('driver.goOffline') : t('panel.goOnline')}
            </Text>
            <Toggle
              value={duty.online}
              label={t('panel.goOnline')}
              disabled={duty.busy}
              onChange={(on) => void duty.setOnline(on)}
            />
          </View>
          {/* offers mode: requests from nearby passengers, newest first */}
          {duty.online && duty.requests.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Text variant="heading">
                {t('request.title')} ({duty.requests.length})
              </Text>
              {duty.requests.map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  onBid={(amount) => duty.bid(r.id, amount)}
                  onSkip={() => void duty.dismiss(r.id)}
                />
              ))}
            </View>
          )}
          {duty.online && duty.requests.length === 0 && (
            <Text color="textMuted" align="center" accessibilityLiveRegion="polite">
              {t('driver.waiting')}
            </Text>
          )}
          {duty.block === 'not_verified' && (
            <StatusPill tone="warning" icon="shield" label={t('driver.notVerified')} />
          )}
          {duty.block === 'no_location' && (
            <StatusPill tone="warning" icon="locate" label={t('driver.needLocation')} />
          )}

          <View style={styles.row}>
            <Card style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <Text variant="caption" color="textMuted">
                {t('panel.completedRides')}
              </Text>
              <Text variant="title" numeric>
                {summary.all}
              </Text>
            </Card>
            <Card style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <Text variant="caption" color="textMuted">
                {t('panel.rating')}
              </Text>
              <Text variant="title" numeric>
                {driver?.rating !== null && driver?.rating !== undefined
                  ? `${driver.rating.toFixed(1)} ★`
                  : t('panel.noRating')}
              </Text>
            </Card>
          </View>

          <View>
            <ListRow
              icon="cash"
              title={t('panel.myEarnings')}
              subtitle={`${t('driver.today')} · ${formatPKR(summary.total, lang)} · ${t('driver.tripCount', { n: summary.trips })}`}
              onPress={() => router.replace('/drive/earnings')}
            />
            <ListRow
              icon="history"
              title={t('panel.tripHistory')}
              onPress={() => router.replace('/drive/earnings')}
            />
          </View>
        </ScrollView>
      </DraggableSheet>

      <BottomSheet
        visible={!!offer}
        onClose={duty.decline}
        accessibilityLabel={t('driver.newRequest')}
      >
        {offer && (
          <>
            <View style={styles.row}>
              <Text variant="title" style={{ flex: 1 }} accessibilityRole="alert">
                {t('driver.newRequest')}
              </Text>
              <CountdownRing key={offer.id} seconds={offer.seconds} secondsLeft={left} />
            </View>
            <Text variant="display" numeric>
              {formatPKR(offer.fare.total, lang)}
            </Text>
            <RiverRoute from={offer.pickup.label} to={offer.dropoff.label} />
            <Text color="textMuted">
              {t('driver.toPickup', {
                km: formatDistanceKm(offer.approach.distanceKm, lang),
                min: formatMinutes(offer.approach.durationMin, lang),
              })}
            </Text>
            <Text color="textMuted">
              {t('driver.tripLength', {
                km: formatDistanceKm(offer.route.distanceKm, lang),
                min: formatMinutes(offer.route.durationMin, lang),
              })}
            </Text>
            <Text variant="caption" color="textMuted">
              {offer.passenger.name}
              {offer.passenger.rating !== null
                ? ` · ${t('driver.passengerRating', { rating: offer.passenger.rating.toFixed(1) })}`
                : ''}
            </Text>
            <StatusPill
              tone="neutral"
              icon="cash"
              label={t('request.paidBy', { method: t(`pay.${offer.paymentMethod}`) })}
            />
            {!!offer.comment && (
              <View style={{ gap: 2 }}>
                <Text variant="caption" color="textMuted">
                  {t('wishes.driverTitle')}
                </Text>
                <Text>{offer.comment}</Text>
              </View>
            )}
            {offer.fare.preview && (
              <StatusPill tone="warning" icon="info" label={t('preview.demoRates')} />
            )}
            <View style={styles.row}>
              <Button
                label={t('driver.decline')}
                variant="secondary"
                style={{ flex: 1 }}
                onPress={duty.decline}
              />
              <Button
                label={t('driver.accept')}
                icon="check"
                style={{ flex: 2 }}
                onPress={duty.accept}
              />
            </View>
          </>
        )}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    position: 'absolute',
    start: spacing.lg,
    end: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    elevation: 6,
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  banner: { position: 'absolute', start: spacing.lg, end: spacing.lg, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 58,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
});
