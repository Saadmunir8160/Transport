import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDistanceKm, formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  Button,
  PressableScale,
  RiverRoute,
  StatusPill,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import type { RideRequest } from '@/driver/services';

const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * One ride request in offers mode: the passenger's offer, their comment and
 * payment method, the trip and the way to the pickup. The driver accepts the
 * passenger's fare or asks for more (within the server's limit); the server
 * decides whether the offer is still possible.
 */
export function RequestCard({
  request,
  onBid,
  onSkip,
}: {
  request: RideRequest;
  onBid: (amount: number) => Promise<void>;
  onSkip: () => void;
}) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const r = request;
  const counters = [1.1, 1.2, 1.3]
    .map((f) => round10(r.offeredFare * f))
    .filter((v, i, a) => v > r.offeredFare && v <= r.counter.max && a.indexOf(v) === i);
  const canCounter = r.countersLeft === null || r.countersLeft > 0;
  const waiting = r.myBid?.status === 'open';

  const send = async (amount: number) => {
    setBusy(amount);
    setError(false);
    try {
      await onBid(amount);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.card, { borderColor: colors.accent, backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color="textMuted">
            {t('request.passengerOffers')} · {r.passenger.name}
            {r.passenger.rating !== null ? `  ★ ${r.passenger.rating.toFixed(1)}` : ''}
          </Text>
          <Text variant="display" numeric style={{ color: colors.primary }}>
            {formatPKR(r.offeredFare, lang)}
          </Text>
        </View>
        <StatusPill
          tone="neutral"
          icon="cash"
          label={t('request.paidBy', { method: t(`pay.${r.paymentMethod}`) })}
        />
      </View>
      <RiverRoute from={r.pickup.label} to={r.dropoff.label} />
      <Text variant="caption" color="textMuted">
        {r.approach
          ? `${t('driver.toPickup', { km: formatDistanceKm(r.approach.distanceKm, lang), min: formatMinutes(r.approach.durationMin, lang) })} · `
          : ''}
        {t('driver.tripLength', {
          km: formatDistanceKm(r.route.distanceKm, lang),
          min: formatMinutes(r.route.durationMin, lang),
        })}
      </Text>
      {!!r.comment && (
        <View style={[styles.comment, { backgroundColor: colors.surfaceSunken }]}>
          <Text variant="caption" color="textMuted">
            {t('wishes.driverTitle')}
          </Text>
          <Text>{r.comment}</Text>
        </View>
      )}
      {r.isDemo && <StatusPill tone="warning" icon="info" label={t('preview.demoRates')} />}

      {waiting ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('request.waiting', { fare: formatPKR(r.myBid!.amount, lang) })}
        </Text>
      ) : (
        <>
          {r.myBid?.status === 'declined' && (
            <StatusPill tone="warning" label={t('request.declined')} />
          )}
          {r.myBid?.status === 'expired' && (
            <StatusPill tone="warning" label={t('request.expired')} />
          )}
          <Button
            label={t('request.acceptFor', { fare: formatPKR(r.offeredFare, lang) })}
            icon="check"
            fullWidth
            loading={busy === r.offeredFare}
            disabled={busy !== null}
            onPress={() => void send(r.offeredFare)}
          />
          {counters.length > 0 && (
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textMuted">
                {t('request.counter')} ·{' '}
                {canCounter
                  ? r.countersLeft !== null
                    ? t('request.countersLeft', { n: r.countersLeft })
                    : ''
                  : t('request.noCounters')}
              </Text>
              <View style={styles.row}>
                {counters.map((v) => (
                  <PressableScale
                    key={v}
                    haptic
                    disabled={!canCounter || busy !== null}
                    onPress={() => void send(v)}
                    accessibilityRole="button"
                    style={[
                      styles.chip,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceRaised,
                        opacity: canCounter ? 1 : 0.4,
                      },
                    ]}
                  >
                    <Text variant="label" numeric>
                      {formatPKR(v, lang)}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </View>
          )}
        </>
      )}
      {error && (
        <Text color="danger" accessibilityRole="alert">
          {t('request.failed')}
        </Text>
      )}
      <Button label={t('request.skip')} variant="quiet" size="md" onPress={onSkip} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  comment: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
