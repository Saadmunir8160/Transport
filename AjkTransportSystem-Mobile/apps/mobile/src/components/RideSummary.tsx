import { View } from 'react-native';
import { formatPKR } from '@azadmove/i18n';
import { Card, PressableScale, RiverRoute, StatusPill, Text, spacing, useLocale, type StatusTone } from '@azadmove/ui';
import type { Ride } from '@/services';

export function formatWhen(ms: number, lang: 'en' | 'ur') {
  try {
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function useStatusLabel() {
  const { t } = useLocale();
  return (r: Ride): { label: string; tone: StatusTone } =>
    r.status === 'completed'
      ? { label: t('history.completed'), tone: 'success' }
      : r.status === 'no_driver'
        ? { label: t('history.noDriver'), tone: 'neutral' }
        : { label: t('history.cancelled'), tone: 'danger' };
}

export function RideSummary({ ride, onPress }: { ride: Ride; onPress?: () => void }) {
  const { lang } = useLocale();
  const statusOf = useStatusLabel();
  const s = statusOf(ride);
  const body = (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Text variant="caption" color="textMuted">
          {formatWhen(ride.createdAt, lang)}
        </Text>
        <StatusPill tone={s.tone} label={s.label} />
      </View>
      <RiverRoute from={ride.pickup.label} to={ride.dropoff.label} height={50} />
      {ride.status === 'completed' && (
        <Text variant="heading" numeric>
          {formatPKR(ride.finalFare ?? ride.estimatedFare.total, lang)}
        </Text>
      )}
    </Card>
  );
  return onPress ? (
    <PressableScale onPress={onPress} pressedScale={0.985} accessibilityRole="button">
      {body}
    </PressableScale>
  ) : (
    body
  );
}
