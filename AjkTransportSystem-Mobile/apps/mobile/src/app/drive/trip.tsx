import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { LatLng } from '@azadmove/shared';
import { formatDistanceKm, formatMinutes, formatPKR } from '@azadmove/i18n';
import { OtpInput, useNetwork, LiveMap } from '@azadmove/app-core';
import {
  BottomSheet,
  Button,
  Card,
  DraggableSheet,
  IconButton,
  ListRow,
  RiverRoute,
  StatusPill,
  SwipeButton,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
  type MapMarker,
} from '@azadmove/ui';
import { api } from '@/lib/api';
import { driverOnly } from '@/driver/components/DriverOnly';
import { driverService, ServiceError } from '@/driver/services';
import { useDuty } from '@/driver/state/duty';

const REASONS = ['reasonNoShow', 'reasonUnsafe', 'reasonVehicle', 'reasonOther'] as const;

/** Turn-by-turn is handed to Google Maps (free intent, no API key needed). */
function openNavigation(to: LatLng) {
  const intent = `google.navigation:q=${to.lat},${to.lng}&mode=d`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`;
  Linking.openURL(intent).catch(() => Linking.openURL(web).catch(() => {}));
}

/** Accepted → arrived → PIN → in progress → complete. */
export default driverOnly(DriverTrip);

function DriverTrip() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { trip, position, background } = useDuty();
  const [arriveError, setArriveError] = useState<string | null>(null);
  const { data: network } = useNetwork(api);
  const [pinSheet, setPinSheet] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [cancelSheet, setCancelSheet] = useState(false);
  const [sheetH, setSheetH] = useState(height * 0.45);
  const [recenter, setRecenter] = useState(0);

  useEffect(() => {
    if (!trip) router.replace('/drive/home');
    else if (trip.status === 'completed') router.replace('/drive/collect');
    else if (trip.status === 'cancelled') router.replace('/drive/home');
  }, [trip]);

  if (!trip) return null;
  const { offer } = trip;
  const toPickup = trip.status === 'accepted' || trip.status === 'arrived';

  const markers: MapMarker[] = [
    { id: 'pickup', kind: 'pickup', lat: offer.pickup.lat, lng: offer.pickup.lng },
    { id: 'drop', kind: 'dropoff', lat: offer.dropoff.lat, lng: offer.dropoff.lng },
    ...(position ? [{ id: 'me', kind: 'driver' as const, ...position }] : []),
  ];

  const submitPin = async (value: string) => {
    try {
      await driverService.start(trip.id, value);
      setPinSheet(false);
      setPin('');
    } catch (e) {
      setPinError(e instanceof ServiceError && e.code === 'wrong_pin');
    }
  };

  const title =
    trip.status === 'accepted'
      ? t('driver.pickUp', { name: offer.passenger.name })
      : trip.status === 'arrived'
        ? t('driver.waitingFor', { name: offer.passenger.name })
        : t('driver.dropOff', { place: offer.dropoff.label });

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        bottomInset={sheetH}
        topInset={insets.top + 64}
        padding={40}
        places={network?.places}
        segments={network?.segments}
        route={toPickup ? offer.approach.path : offer.route.path}
        markers={markers}
        recenterKey={recenter}
      />

      {/* where the driver is heading now, floating over the map */}
      <View style={[styles.top, { top: insets.top + spacing.sm }]}>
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
            style={[styles.dot, { backgroundColor: position ? colors.accent : colors.warning }]}
          />
          <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {toPickup ? offer.pickup.label : offer.dropoff.label}
          </Text>
        </View>
        <IconButton
          icon="locate"
          accessibilityLabel={t('map.recenter')}
          onPress={() => setRecenter((n) => n + 1)}
        />
      </View>

      <DraggableSheet peek={210 + insets.bottom} onVisibleHeight={setSheetH}>
        <ScrollView
          contentContainerStyle={{ gap: spacing.md, paddingBottom: insets.bottom }}
          style={{ maxHeight: height * 0.5 }}
          bounces={false}
        >
          <Text variant="title" accessibilityLiveRegion="polite">
            {title}
          </Text>
          <Text color="textMuted">
            {trip.status === 'accepted'
              ? t('driver.toPickup', {
                  km: formatDistanceKm(offer.approach.distanceKm, lang),
                  min: formatMinutes(offer.approach.durationMin, lang),
                })
              : t('driver.tripLength', {
                  km: formatDistanceKm(offer.route.distanceKm, lang),
                  min: formatMinutes(offer.route.durationMin, lang),
                })}
          </Text>
          <Card>
            <RiverRoute from={offer.pickup.label} to={offer.dropoff.label} />
            {/* the fare (agreed and locked in offers mode) and how the passenger pays */}
            <Text variant="caption" color="textMuted">
              {formatPKR(trip.agreedFare ?? offer.fare.total, lang)} ·{' '}
              {trip.agreedFare !== undefined ? t('offer.agreed') : t('booking.estimatedFare')} ·{' '}
              {t('request.paidBy', { method: t(`pay.${trip.paymentMethod}`) })}
            </Text>
          </Card>
          {!!trip.comment && (
            <Card tone="accent">
              <Text variant="caption" color="textMuted">
                {t('wishes.driverTitle')}
              </Text>
              <Text>{trip.comment}</Text>
            </Card>
          )}

          {toPickup && offer.passenger.phone && (
            <Button
              label={t('trip.call')}
              icon="phone"
              variant="secondary"
              fullWidth
              onPress={() => Linking.openURL(`tel:${offer.passenger.phone}`).catch(() => {})}
            />
          )}

          {trip.status !== 'arrived' && (
            <Button
              label={t('driver.navigate')}
              icon="navigate"
              variant="secondary"
              fullWidth
              onPress={() => openNavigation(toPickup ? offer.pickup : offer.dropoff)}
            />
          )}

          {trip.status === 'accepted' && (
            <SwipeButton
              label={t('driver.swipeArrived')}
              onComplete={() => {
                setArriveError(null);
                driverService
                  .arrived(trip.id)
                  .catch((e) =>
                    setArriveError(
                      e instanceof ServiceError && e.code === 'not_at_pickup'
                        ? t('driver.notAtPickup')
                        : t('driver.locationUnavailable')
                    )
                  );
              }}
            />
          )}
          {arriveError && trip.status === 'accepted' && (
            <StatusPill tone="warning" icon="pin" label={arriveError} />
          )}
          {background === 'denied' && (
            <StatusPill tone="warning" icon="locate" label={t('driver.bgDenied')} />
          )}
          {trip.status === 'arrived' && (
            <Button
              label={t('driver.pinTitle')}
              icon="shield"
              fullWidth
              onPress={() => setPinSheet(true)}
            />
          )}
          {trip.status === 'in_progress' && (
            <SwipeButton
              label={t('driver.swipeComplete')}
              onComplete={() => void driverService.complete(trip.id).catch(() => {})}
            />
          )}

          {toPickup && (
            <Button
              label={t('driver.cancelRide')}
              variant="quiet"
              onPress={() => setCancelSheet(true)}
            />
          )}
        </ScrollView>
      </DraggableSheet>

      <BottomSheet
        visible={pinSheet}
        onClose={() => setPinSheet(false)}
        accessibilityLabel={t('driver.pinTitle')}
      >
        <Text variant="title">{t('driver.pinTitle')}</Text>
        <Text color="textMuted">{t('driver.pinBody')}</Text>
        <OtpInput
          length={4}
          label={t('driver.pinTitle')}
          value={pin}
          error={pinError}
          onChange={(v) => {
            setPin(v);
            setPinError(false);
            if (v.length === 4) submitPin(v);
          }}
        />
        {pinError && (
          <Text color="danger" align="center" accessibilityRole="alert">
            {t('driver.pinWrong')}
          </Text>
        )}
      </BottomSheet>

      <BottomSheet
        visible={cancelSheet}
        onClose={() => setCancelSheet(false)}
        accessibilityLabel={t('driver.cancelTitle')}
      >
        <Text variant="title">{t('driver.cancelTitle')}</Text>
        {REASONS.map((r) => (
          <ListRow
            key={r}
            icon="close"
            title={t(`driver.${r}`)}
            onPress={async () => {
              setCancelSheet(false);
              await driverService.cancel(trip.id, r).catch(() => {});
            }}
          />
        ))}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    position: 'absolute',
    start: spacing.lg,
    end: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    elevation: 8,
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
