import { StyleSheet, View } from 'react-native';
import type { RideCategory } from '@azadmove/shared';
import { formatPKR } from '@azadmove/i18n';
import {
  Avatar,
  Card,
  Icon,
  PressableScale,
  StatusPill,
  Text,
  VehicleArt,
  radius,
  spacing,
  useLocale,
  useTheme,
  type IconName,
} from '@azadmove/ui';
import type { DriverInfo, FareBreakdown } from '@/services';

export { OtpInput, RatingStars } from '@azadmove/app-core';

export const CATEGORY_ICON: Record<RideCategory, IconName> = {
  bike: 'bike',
  rickshaw: 'rickshaw',
  car: 'car',
  car_ac: 'carAc',
};

/** Short, readable ride reference from its id, e.g. AM-7F18C2 - the admin shows the same. */
export const bookingId = (id: string) => `AM-${id.slice(-6).toUpperCase()}`;

export function CategoryCard({
  category,
  seats,
  fare,
  selected,
  onPress,
}: {
  category: RideCategory;
  seats: number;
  fare: FareBreakdown;
  selected: boolean;
  onPress: () => void;
}) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic
      pressedScale={0.98}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[
        styles.category,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.categoryArt,
          { backgroundColor: selected ? colors.surface : colors.surfaceSunken },
        ]}
      >
        <VehicleArt kind={category} width={78} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{t(`ride.categories.${category}`)}</Text>
        <Text variant="heading" numeric style={{ color: colors.primary }}>
          {formatPKR(fare.total, lang)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="user" size={13} color="textMuted" />
          <Text variant="caption" color="textMuted">
            {seats === 1 ? t('quote.seat') : t('quote.seats', { n: seats })}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.radio,
          {
            borderColor: selected ? colors.accent : colors.borderStrong,
            backgroundColor: selected ? colors.accent : 'transparent',
          },
        ]}
      >
        {selected && <Icon name="check" size={14} tint={colors.textOnPrimary} strokeWidth={2.8} />}
      </View>
    </PressableScale>
  );
}

/** Compact vehicle choice for a horizontal row on the map sheet: picture, name, fare. */
export function CategoryTile({
  category,
  fare,
  selected,
  onPress,
}: {
  category: RideCategory;
  fare: FareBreakdown;
  selected: boolean;
  onPress: () => void;
}) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic
      pressedScale={0.97}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${t(`ride.categories.${category}`)}, ${formatPKR(fare.total, lang)}`}
      style={[
        styles.tile,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      <VehicleArt kind={category} width={74} />
      <Text variant="bodyStrong" numberOfLines={1}>
        {t(`ride.categories.${category}`)}
      </Text>
      <Text variant="label" numeric style={{ color: selected ? colors.primary : colors.textMuted }}>
        {formatPKR(fare.total, lang)}
      </Text>
    </PressableScale>
  );
}

export function FareBreakdownView({
  fare,
  km,
  minutes,
}: {
  fare: FareBreakdown;
  km: number;
  minutes: number;
}) {
  const { t, lang } = useLocale();
  const row = (label: string, amount: number, strong = false) => (
    <View style={styles.fareRow}>
      <Text
        variant={strong ? 'bodyStrong' : 'body'}
        color={strong ? 'text' : 'textMuted'}
        style={{ flex: 1 }}
      >
        {label}
      </Text>
      <Text variant={strong ? 'heading' : 'bodyStrong'} numeric>
        {formatPKR(amount, lang)}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      {fare.preview && <StatusPill label={t('preview.demoRates')} tone="warning" icon="info" />}
      {row(t('quote.base'), fare.base)}
      {row(t('quote.distancePart', { km: km.toFixed(1), rate: fare.perKm }), fare.distancePart)}
      {row(t('quote.timePart', { min: minutes, rate: fare.perMin }), fare.timePart)}
      {fare.minimumApplied && (
        <Text variant="caption" color="warning">
          {t('quote.minimum')} · {formatPKR(fare.minimumFare, lang)}
        </Text>
      )}
      {row(t('quote.total'), fare.total, true)}
      <Text variant="caption" color="textMuted">
        {t('quote.estimateNote')}
      </Text>
    </View>
  );
}

export function DriverCard({ driver }: { driver: DriverInfo }) {
  const { t } = useLocale();
  const { colors } = useTheme();
  return (
    <Card>
      <View style={styles.driverRow}>
        <Avatar name={driver.name} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {driver.name}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {driver.vehicle.colour} {driver.vehicle.model}
          </Text>
          {driver.rating !== null && (
            <Text variant="caption" color="textMuted">
              {t('trip.rating', { rating: driver.rating.toFixed(1) })}
            </Text>
          )}
        </View>
        <View style={[styles.plate, { borderColor: colors.text }]}>
          <Text variant="label" numeric style={{ writingDirection: 'ltr' }}>
            {driver.vehicle.plate}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  otpRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  otpBox: {
    width: 46,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  stars: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  categoryArt: {
    width: 96,
    height: 60,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    width: 112,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fareRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // drawn like a number plate: a small rectangle, not a pill
  plate: { borderWidth: 1.5, borderRadius: 4, paddingHorizontal: spacing.sm, paddingVertical: 2 },
});
