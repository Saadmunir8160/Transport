import { useState, type ComponentRef, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { hasArabicScript } from '@azadmove/i18n';
import { useLocale, useTheme } from '../providers';
import { fontFamily, motion, radius, spacing } from '../tokens';
import { Icon, type IconName } from '../icons/Icon';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  hint?: string;
  error?: string;
  /** fixed text before the input, e.g. "+92" - always rendered left-to-right */
  prefix?: string;
  icon?: IconName;
  /** numbers, phone numbers, plates: keep left-to-right even in Urdu */
  ltr?: boolean;
}

export function TextField({
  label,
  hint,
  error,
  prefix,
  icon,
  ltr,
  onFocus,
  onBlur,
  value,
  ref,
  ...rest
}: TextFieldProps & { ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { colors } = useTheme();
  const { isRTL } = useLocale();
  const [focused, setFocused] = useState(false);
  const focus = useDerivedValue(() => withTiming(focused ? 1 : 0, { duration: motion.fast }));

  const frame = useAnimatedStyle(() => ({
    borderColor: error
      ? colors.danger
      : interpolateColor(focus.value, [0, 1], [colors.borderStrong, colors.focus]),
    borderWidth: 1.5,
  }));

  const urduValue = typeof value === 'string' && hasArabicScript(value);
  const alignRight = ltr ? false : isRTL;

  return (
    <View style={styles.wrap}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {/* phone numbers and plates read left-to-right even inside Urdu screens */}
      <Animated.View
        style={[styles.frame, { backgroundColor: colors.surface }, ltr && { direction: 'ltr' }, frame]}>
        {icon && <Icon name={icon} size={20} color="textMuted" />}
        {prefix && (
          <Text variant="bodyStrong" color="textMuted" style={styles.prefix}>
            {prefix}
          </Text>
        )}
        <TextInput
          ref={ref}
          value={value}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accent}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: urduValue ? fontFamily.urdu : fontFamily.bodyMedium,
              textAlign: alignRight ? 'right' : 'left',
              writingDirection: ltr ? 'ltr' : undefined,
            },
          ]}
          {...rest}
        />
      </Animated.View>
      {(error || hint) && (
        <View style={styles.helpRow}>
          {error && <Icon name="alert" size={16} color="danger" />}
          <Text variant="caption" color={error ? 'danger' : 'textMuted'} style={styles.help}>
            {error ?? hint}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs + 2 },
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    minHeight: 54,
  },
  prefix: { writingDirection: 'ltr' },
  // the frame already draws the focus ring; on the web the browser would add a second one inside it
  input: { flex: 1, fontSize: 16, paddingVertical: spacing.md, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  help: { flexShrink: 1 },
});
