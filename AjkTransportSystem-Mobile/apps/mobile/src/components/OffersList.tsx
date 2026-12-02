import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  Avatar,
  BottomSheet,
  Button,
  ContourLoader,
  StatusPill,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { OfferStepper } from '@/components/BookingOptions';
import { rideService, ServiceError, type DriverOffer, type Ride } from '@/services';

/**
 * Offers mode, while searching: every live offer from the drivers who were
 * asked (real drivers from the server - never invented), best ETA first.
 * The passenger accepts one (the server locks the fare and assigns the
 * driver) or declines it, and may change their own offer.
 */
export function OffersList({
  ride,
  onRide,
  onCancel,
}: {
  ride: Ride;
  onRide: (r: Ride) => void;
  onCancel: () => void;
}) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const [offers, setOffers] = useState<DriverOffer[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);
  const [newFare, setNewFare] = useState(ride.offeredFare ?? 0);

  const upsert = useCallback(
    (o: DriverOffer) =>
      setOffers((l) => [
        ...(l ?? []).filter((x) => x.id !== o.id && x.driver.id !== o.driver.id),
        o,
      ]),
    []
  );
  const drop = useCallback(
    (id: string) => setOffers((l) => (l ?? []).filter((x) => x.id !== id)),
    []
  );

  useEffect(() => {
    let alive = true;
    rideService.offers(ride.id).then(
      (l) =>
        alive &&
        setOffers((cur) => [...l, ...(cur ?? []).filter((c) => !l.some((x) => x.id === c.id))]),
      () => alive && setOffers((cur) => cur ?? [])
    );
    const off = rideService.watchOffers(ride.id, upsert, drop);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      off();
      clearInterval(tick);
    };
  }, [ride.id, upsert, drop]);

  const live = (offers ?? [])
    .filter((o) => o.expiresAt > now)
    .sort((a, b) => (a.etaMin ?? 99) - (b.etaMin ?? 99) || a.amount - b.amount);

  const accept = async (o: DriverOffer) => {
    setBusy(o.id);
    setMessage(null);
    try {
      onRide(await rideService.acceptOffer(ride.id, o.id));
    } catch (e) {
      drop(o.id);
      setMessage(
        e instanceof ServiceError &&
          (e.code === 'offer_unavailable' || e.code === 'driver_unavailable')
          ? t('offer.gone')
          : t('states.errorBody')
      );
    } finally {
      setBusy(null);
    }
  };

  const decline = async (o: DriverOffer) => {
    drop(o.id);
    await rideService.declineOffer(ride.id, o.id).catch(() => {});
  };

  const saveFare = async () => {
    setBusy('fare');
    setMessage(null);
    try {
      onRide(await rideService.changeFare(ride.id, newFare));
      setRaising(false);
    } catch {
      setMessage(t('states.errorBody'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.head, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color="textMuted">
            {t('offer.yourOffer')} · {t(`pay.${ride.paymentMethod}`)}
          </Text>
          <Text variant="title" numeric>
            {formatPKR(ride.offeredFare ?? 0, lang)}
          </Text>
        </View>
        {ride.offerRange && (
          <Button
            label={t('offer.raise')}
            size="md"
            variant="secondary"
            onPress={() => {
              setNewFare(ride.offeredFare ?? 0);
              setRaising(true);
            }}
          />
        )}
      </View>

      {message && (
        <Text color="warning" accessibilityRole="alert" style={{ marginTop: spacing.sm }}>
          {message}
        </Text>
      )}

      <FlatList
        data={live}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.md, flexGrow: 1 }}
        ListEmptyComponent={
          <View style={styles.empty} accessibilityLiveRegion="polite">
            <ContourLoader size={96} accessibilityLabel={t('offer.waiting')} />
            <Text variant="heading" align="center">
              {t('offer.waiting')}
            </Text>
            <Text color="textMuted" align="center">
              {offers === null ? t('common.loading') : t('offer.noneYet')}
            </Text>
          </View>
        }
        renderItem={({ item: o }) => {
          const left = Math.max(0, Math.round((o.expiresAt - now) / 1000));
          return (
            <View
              style={[
                styles.card,
                { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
              ]}
              accessibilityLabel={`${o.driver.name}, ${formatPKR(o.amount, lang)}`}
            >
              <View style={styles.row}>
                <Avatar name={o.driver.name} size={46} tone="primary" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {o.driver.name}
                    {o.driver.rating !== null ? `  ★ ${o.driver.rating.toFixed(1)}` : ''}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {o.driver.vehicle
                      ? `${o.driver.vehicle.colour} ${o.driver.vehicle.make} · ${o.driver.vehicle.plate}`
                      : ''}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {o.driver.completedTrips > 0
                      ? t('offer.trips', { n: o.driver.completedTrips })
                      : t('offer.newDriver')}
                    {o.etaMin !== null
                      ? ` · ${t('offer.away', { min: formatMinutes(o.etaMin, lang) })}`
                      : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text variant="title" numeric style={{ color: colors.primary }}>
                    {formatPKR(o.amount, lang)}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {o.kind === 'accept' ? t('offer.acceptsYours') : t('offer.asksFor')}
                  </Text>
                </View>
              </View>
              <View style={styles.row}>
                <StatusPill
                  tone={left <= 10 ? 'warning' : 'neutral'}
                  icon="clock"
                  label={t('offer.secondsLeft', { sec: left })}
                />
                <View style={{ flex: 1 }} />
                <Button
                  label={t('offer.decline')}
                  size="md"
                  variant="quiet"
                  onPress={() => void decline(o)}
                />
                <Button
                  label={t('offer.accept')}
                  size="md"
                  icon="check"
                  loading={busy === o.id}
                  disabled={!!busy}
                  onPress={() => void accept(o)}
                />
              </View>
            </View>
          );
        }}
      />

      <Button label={t('finding.cancel')} variant="secondary" fullWidth onPress={onCancel} />

      <BottomSheet
        visible={raising}
        onClose={() => setRaising(false)}
        accessibilityLabel={t('offer.raiseTitle')}
      >
        <Text variant="title">{t('offer.raiseTitle')}</Text>
        {ride.offerRange && (
          <OfferStepper
            value={newFare}
            recommended={ride.estimatedFare.total}
            min={ride.offerRange.min}
            max={ride.offerRange.max}
            onChange={setNewFare}
          />
        )}
        <Button
          label={t('offer.update')}
          fullWidth
          loading={busy === 'fare'}
          disabled={newFare === ride.offeredFare}
          onPress={() => void saveFare()}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
