import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, PressableScale, Text, radius, spacing, useLocale, useTheme } from '@azadmove/ui';

/** Six boxes over one hidden input, so paste and SMS autofill work. */
export function OtpInput({
  value,
  onChange,
  error,
  length = 6,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: boolean;
  length?: number;
  label?: string;
}) {
  const { colors } = useTheme();
  const { t } = useLocale();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel={label ?? t('auth.code')} style={[styles.otpRow, { direction: 'ltr' }]}>
      {Array.from({ length }, (_, i) => {
        const active = focused && (i === value.length || (i === length - 1 && value.length === length));
        return (
          <View
            key={i}
            style={[
              styles.otpBox,
              { backgroundColor: colors.surface, borderColor: error ? colors.danger : active ? colors.focus : colors.borderStrong },
            ]}>
            <Text variant="title" numeric>
              {value[i] ?? ''}
            </Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={length === 6 ? 'sms-otp' : 'off'}
        maxLength={length}
        autoFocus
        accessibilityLabel={label ?? t('auth.code')}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

export function RatingStars({ value, onChange, size = 40 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  const { colors } = useTheme();
  const { t } = useLocale();
  return (
    // five plain buttons: an "adjustable" wrapper around them would hide them from TalkBack
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <PressableScale
          key={n}
          disabled={!onChange}
          onPress={() => onChange?.(n)}
          haptic
          pressedScale={0.85}
          accessibilityRole="button"
          accessibilityState={{ selected: n <= value, disabled: !onChange }}
          accessibilityLabel={t('common.stars', { n })}>
          <Icon name="star" size={size} tint={n <= value ? colors.warning : colors.borderStrong} strokeWidth={n <= value ? 2.4 : 1.75} />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  otpRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  otpBox: { width: 46, height: 56, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  stars: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
});
