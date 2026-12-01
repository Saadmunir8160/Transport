import { StyleSheet, View } from 'react-native';
import { formatPKR } from '@azadmove/i18n';
import { RIDE_COMMENT_MAX } from '@azadmove/shared';
import {
  Icon,
  IconButton,
  PressableScale,
  Text,
  TextField,
  radius,
  spacing,
  useLocale,
  useTheme,
  type IconName,
} from '@azadmove/ui';
import type { PaymentMethod } from '@/services';

const STEP = 10;

/**
 * "Offer your fare": the fare the server recommends (Dijkstra distance × the
 * admin's rates) and − / + Rs 10 steps inside the range the server allows.
 * The server checks the range again; this only keeps the passenger inside it.
 */
export function OfferStepper({
  value,
  recommended,
  min,
  max,
  onChange,
}: {
  value: number;
  recommended: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <View
      style={[styles.offer, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
    >
      <Text variant="label" color="textMuted">
        {t('offer.title')}
      </Text>
      <View style={styles.offerRow}>
        <IconButton
          icon="minus"
          accessibilityLabel={t('offer.lower')}
          disabled={value <= min}
          onPress={() => onChange(clamp(value - STEP))}
        />
        <Text
          variant="display"
          numeric
          style={{ flex: 1, textAlign: 'center' }}
          accessibilityLiveRegion="polite"
        >
          {formatPKR(value, lang)}
        </Text>
        <IconButton
          icon="plus"
          accessibilityLabel={t('offer.higher')}
          disabled={value >= max}
          onPress={() => onChange(clamp(value + STEP))}
        />
      </View>
      <PressableScale onPress={() => onChange(clamp(recommended))} accessibilityRole="button">
        <Text variant="caption" color="textMuted" align="center">
          {t('offer.recommended', { fare: formatPKR(recommended, lang) })} ·{' '}
          {t('offer.range', { min: formatPKR(min, lang), max: formatPKR(max, lang) })}
        </Text>
      </PressableScale>
    </View>
  );
}

const WISH_CHIPS = ['luggage', 'childSeat', 'ac', 'gate'] as const;

/** "Comments & wishes": free text (max 300) plus quick chips that add a phrase. */
export function WishesField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useLocale();
  const { colors } = useTheme();
  const add = (phrase: string) => {
    if (value.includes(phrase)) return;
    const next = value.trim() ? `${value.trim()}. ${phrase}` : phrase;
    if (next.length <= RIDE_COMMENT_MAX) onChange(next);
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={t('wishes.title')}
        placeholder={t('wishes.placeholder')}
        value={value}
        onChangeText={(v) => onChange(v.slice(0, RIDE_COMMENT_MAX))}
        multiline
        maxLength={RIDE_COMMENT_MAX}
        hint={`${t('wishes.note')} ${t('wishes.count', { n: value.length, max: RIDE_COMMENT_MAX })}`}
      />
      <View style={styles.chips}>
        {WISH_CHIPS.map((k) => (
          <PressableScale
            key={k}
            haptic
            onPress={() => add(t(`wishes.${k}`))}
            style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text variant="caption">{t(`wishes.${k}`)}</Text>
          </PressableScale>
        ))}
        {[2, 3, 4].map((n) => (
          <PressableScale
            key={n}
            haptic
            onPress={() => add(t('wishes.people', { n }))}
            style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text variant="caption">{t('wishes.people', { n })}</Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const METHOD_ICON: Record<PaymentMethod, IconName> = {
  cash: 'cash',
  jazzcash: 'phone',
  easypaisa: 'phone',
  card: 'cash',
};

/** Only the methods the server says are usable in this city (cash at least). */
export function PaymentPicker({
  methods,
  value,
  onChange,
}: {
  methods: PaymentMethod[];
  value: PaymentMethod;
  onChange: (m: PaymentMethod) => void;
}) {
  const { t } = useLocale();
  const { colors } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm }}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('pay.title')}
    >
      <Text variant="label" color="textMuted">
        {t('pay.title')}
      </Text>
      <View style={styles.chips}>
        {methods.map((m) => {
          const on = m === value;
          return (
            <PressableScale
              key={m}
              haptic
              onPress={() => onChange(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[
                styles.method,
                {
                  borderColor: on ? colors.accent : colors.border,
                  backgroundColor: on ? colors.accentSoft : colors.surface,
                },
              ]}
            >
              <Icon name={METHOD_ICON[m]} size={18} color={on ? 'primary' : 'textMuted'} />
              <Text variant="label">{t(`pay.${m}`)}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export const paymentLabel = (
  t: (k: string, p?: Record<string, string | number>) => string,
  m: PaymentMethod
) => t(`pay.${m}`);

const styles = StyleSheet.create({
  offer: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  offerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
});
