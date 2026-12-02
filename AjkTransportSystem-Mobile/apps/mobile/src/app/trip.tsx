import { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  DraggableSheet,
  IconButton,
  ListRow,
  StatusPill,
  StepTracker,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
  type MapMarker,
} from '@azadmove/ui';
import { canMove, gpsFreshness, LiveMap } from '@azadmove/app-core';
import { useEmergencyContact, useNetwork } from '@/state/hooks';
import { useRide } from '@/state/ride';

const CANCEL_REASONS = ['reasonWait', 'reasonChanged', 'reasonWrong', 'reasonOther'] as const;

/**
 * The ride in progress, map first: the driver's car moving on the street map
 * from real GPS (an old fix turns grey, a lost signal hides the car), the
 * driver card with call / share / safety floating on top, and a sheet with
 * the status steps, the trip PIN and cancelling.
 */
export default function TripScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { ride, restoring, cancel, clear } = useRide();
  const { data: network } = useNetwork();
  const { contact } = useEmergencyContact();
  const [sos, setSos] = useState(false);
  const [cancelSheet, setCancelSheet] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [sheetH, setSheetH] = useState(height * 0.4);

  // re-evaluate GPS freshness every second
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (restoring) return; // still re-reading the ride after a restart
    if (!ride) router.replace('/home');
    else if (ride.status === 'completed') router.replace('/complete');
    else if (ride.status === 'cancelled') {
      clear();
      router.replace('/home');
    }
  }, [ride, restoring, clear]);

  if (!ride) return null;

  const freshness = gpsFreshness(ride.driverPosition?.at, now);
  const ageSec = ride.driverPosition ? Math.round((now - ride.driverPosition.at) / 1000) : 0;
  const markers: MapMarker[] = [
    { id: 'pickup', kind: 'pickup', lat: ride.pickup.lat, lng: ride.pickup.lng },
    { id: 'drop', kind: 'dropoff', lat: ride.dropoff.lat, lng: ride.dropoff.lng },
    // never draw an old position as if it were live (§10); a lost signal hides the car
    ...(ride.driverPosition && freshness !== 'lost'
      ? [
          {
            id: 'driver',
            kind: 'driver' as const,
            ...ride.driverPosition,
            stale: freshness === 'stale',
          },
        ]
      : []),
  ];

  const title =
    ride.status === 'arrived'
      ? t('trip.arrived')
      : ride.status === 'in_progress'
        ? t('trip.inProgress', { place: ride.dropoff.label })
        : t('trip.driverComing');

  const share = () =>
    Share.share({
      message: t('trip.shareMessage', {
        driver: ride.driver?.name ?? '',
        vehicle: `${ride.driver?.vehicle.colour ?? ''} ${ride.driver?.vehicle.model ?? ''}`.trim(),
        plate: ride.driver?.vehicle.plate ?? '',
        place: ride.dropoff.label,
      }),
    });

  const call = (number: string) => Linking.openURL(`tel:${number}`).catch(() => {});
  const showEta = ride.status === 'accepted' && !!ride.etaMin && freshness !== 'lost';

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        topInset={insets.top + 200}
        bottomInset={sheetH}
        padding={40}
        places={network?.places}
        segments={network?.segments}
        route={ride.route.path}
        markers={markers}
        fit={[
          ride.pickup,
          ride.dropoff,
          ...(ride.driverPosition && ride.status === 'accepted' ? [ride.driverPosition] : []),
        ]}
      />

      <View style={[styles.top, { top: insets.top + spacing.sm }]}>
        <View style={styles.topRow}>
          <IconButton
            icon="back"
            accessibilityLabel={t('nav.home')}
            onPress={() => router.replace('/home')}
          />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  shadowColor: colors.shadow,
                },
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: freshness === 'live' ? colors.accent : colors.warning },
                ]}
              />
              <Text variant="label">
                {ride.status === 'in_progress' ? t('trip.rideInProgress') : title}
              </Text>
            </View>
          </View>
          <IconButton
            icon="shield"
            tone="danger"
            accessibilityLabel={t('trip.sos')}
            onPress={() => setSos(true)}
          />
        </View>

        {/* the driver, floating over the map */}
        {ride.driver && (
          <View
            style={[
              styles.driverCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                shadowColor: colors.shadow,
              },
            ]}
          >
            <View style={styles.driverRow}>
              <Avatar name={ride.driver.name} size={52} tone="primary" />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {ride.driver.name}
                  {ride.driver.rating !== null ? `  ★ ${ride.driver.rating.toFixed(1)}` : ''}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {`${ride.driver.vehicle.colour} ${ride.driver.vehicle.model}`.trim()}
                </Text>
              </View>
              <View style={[styles.plate, { borderColor: colors.text }]}>
                <Text variant="label" numeric style={{ writingDirection: 'ltr' }}>
                  {ride.driver.vehicle.plate}
                </Text>
              </View>
            </View>
            <View style={styles.driverActions}>
              <Button
                label={t('trip.call')}
                icon="phone"
                variant="secondary"
                size="md"
                // three across a phone: slim side padding keeps each label on one line
                style={{ flex: 1, paddingHorizontal: spacing.sm }}
                disabled={!ride.driver.phone}
                onPress={() => ride.driver?.phone && call(ride.driver.phone)}
              />
              <Button
                label={t('trip.share')}
                icon="route"
                variant="secondary"
                size="md"
                // three across a phone: slim side padding keeps each label on one line
                style={{ flex: 1, paddingHorizontal: spacing.sm }}
                onPress={share}
              />
              <Button
                label={t('trip.safety')}
                icon="shield"
                variant="secondary"
                size="md"
                // three across a phone: slim side padding keeps each label on one line
                style={{ flex: 1, paddingHorizontal: spacing.sm }}
                onPress={() => setSos(true)}
              />
            </View>
          </View>
        )}

        {showEta && (
          <View
            style={[
              styles.eta,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                shadowColor: colors.shadow,
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <Text variant="caption" color="textMuted">
              {t('trip.arrivingIn')}
            </Text>
            <Text variant="heading" numeric>
              {formatMinutes(ride.etaMin!, lang)}
            </Text>
          </View>
        )}
      </View>

      <DraggableSheet peek={170 + insets.bottom} onVisibleHeight={setSheetH}>
        <ScrollView
          contentContainerStyle={{ gap: spacing.md, paddingBottom: insets.bottom }}
          style={{ maxHeight: height * 0.45 }}
          bounces={false}
        >
          <View style={{ gap: spacing.xs }} accessibilityLiveRegion="polite">
            <Text variant="title">{title}</Text>
            {freshness === 'live' && <StatusPill tone="live" label={t('ride.driverLive')} />}
            {freshness === 'stale' && (
              <StatusPill
                tone="warning"
                icon="clock"
                label={t('ride.driverLastSeen', { sec: ageSec })}
              />
            )}
          </View>

          {/* accepted → arrived → in progress, straight from the ride status */}
          <StepTracker
            steps={[t('booking.stepOnTheWay'), t('booking.stepReached'), t('booking.stepStarted')]}
            current={ride.status === 'in_progress' ? 2 : ride.status === 'arrived' ? 1 : 0}
          />

          {(ride.status === 'accepted' || ride.status === 'arrived') && (
            <Card tone="accent">
              <View style={styles.pinRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="overline" color="textMuted">
                    {t('trip.pin')}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {t('trip.pinHint')}
                  </Text>
                </View>
                <Text
                  variant="display"
                  numeric
                  style={{ letterSpacing: 6, writingDirection: 'ltr' }}
                >
                  {ride.pin}
                </Text>
              </View>
            </Card>
          )}

          <ListRow
            icon="pickup"
            title={ride.pickup.label}
            subtitle={t('ride.pickup')}
            showChevron={false}
          />
          <ListRow
            icon="dropoff"
            title={ride.dropoff.label}
            subtitle={t('ride.dropoff')}
            showChevron={false}
          />
          {/* the fare agreed with this driver is locked; how it will be paid */}
          <ListRow
            icon="cash"
            title={formatPKR(ride.agreedFare ?? ride.estimatedFare.total, lang)}
            subtitle={`${ride.agreedFare !== undefined ? t('offer.agreed') : t('booking.estimatedFare')} · ${t(`pay.${ride.paymentMethod}`)}`}
            showChevron={false}
          />
          {!!ride.comment && (
            <ListRow
              icon="info"
              title={ride.comment}
              subtitle={t('wishes.title')}
              showChevron={false}
            />
          )}

          {canMove(ride.status, 'cancelled') && (
            <Button
              label={t('trip.cancelRide')}
              variant="quiet"
              onPress={() => setCancelSheet(true)}
            />
          )}
        </ScrollView>
      </DraggableSheet>

      <BottomSheet
        visible={sos}
        onClose={() => setSos(false)}
        accessibilityLabel={t('trip.sosTitle')}
      >
        <Text variant="title">{t('trip.sosTitle')}</Text>
        <Text color="textMuted">{t('trip.sosBody')}</Text>
        {contact && (
          <Button
            label={t('trip.callContact', { name: contact.name })}
            icon="phone"
            fullWidth
            onPress={() => call(contact.phone)}
          />
        )}
        <Button
          label={t('trip.callRescue')}
          icon="phone"
          variant="danger"
          fullWidth
          onPress={() => call('1122')}
        />
        <Button
          label={t('trip.callPolice')}
          icon="phone"
          variant="secondary"
          fullWidth
          onPress={() => call('15')}
        />
      </BottomSheet>

      <BottomSheet
        visible={cancelSheet}
        onClose={() => setCancelSheet(false)}
        accessibilityLabel={t('trip.cancelTitle')}
      >
        <Text variant="title">{t('trip.cancelTitle')}</Text>
        {CANCEL_REASONS.map((r) => (
          <ListRow
            key={r}
            icon="close"
            title={t(`trip.${r}`)}
            onPress={async () => {
              setCancelSheet(false);
              await cancel(r);
            }}
          />
        ))}
      </BottomSheet>
    </View>
  );
}

const float = {
  borderWidth: 1,
  elevation: 8,
  shadowOpacity: 0.14,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', start: spacing.lg, end: spacing.lg, gap: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    ...float,
  },
  liveDot: { width: 10, height: 10, borderRadius: 5 },
  driverCard: { padding: spacing.md, gap: spacing.md, borderRadius: radius.lg, ...float },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  driverActions: { flexDirection: 'row', gap: spacing.sm },
  // drawn like a number plate: a small rectangle, not a pill
  plate: { borderWidth: 1.5, borderRadius: 4, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  eta: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    ...float,
  },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
