import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../providers';
import { radius, spacing, type ThemeColors } from '../tokens';
import { Icon, type IconName } from '../icons/Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

const scheme: Record<ButtonVariant, { bg: keyof ThemeColors | 'transparent'; fg: keyof ThemeColors; border?: keyof ThemeColors }> = {
  primary: { bg: 'primary', fg: 'textOnPrimary' },
  secondary: { bg: 'surface', fg: 'text', border: 'borderStrong' },
  quiet: { bg: 'transparent', fg: 'primary' },
  danger: { bg: 'danger', fg: 'textOnPrimary' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  loading,
  disabled,
  fullWidth,
  style,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useTheme();
  const s = scheme[variant];
  const inactive = disabled || loading;
  // textOnPrimary is white in daylight and near-black at midnight: both read well on primary and danger
  const fg = colors[s.fg];

  return (
    <PressableScale
      haptic={variant === 'primary'}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: !!loading, disabled: !!inactive }}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        {
          backgroundColor: s.bg === 'transparent' ? 'transparent' : colors[s.bg],
          borderColor: s.border ? colors[s.border] : 'transparent',
          opacity: disabled ? 0.45 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          icon && <Icon name={icon} size={20} tint={fg} />
        )}
        {/* a long label wraps centred inside the button instead of hugging the left edge */}
        <Text variant="bodyStrong" style={[styles.label, { color: fg }]}>
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  size = 44,
  disabled = false,
}: {
  icon: IconName;
  onPress?: () => void;
  accessibilityLabel: string;
  tone?: 'surface' | 'primary' | 'danger';
  size?: number;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const bg = tone === 'primary' ? colors.primary : tone === 'danger' ? colors.danger : colors.surface;
  const fg = tone === 'surface' ? colors.text : colors.textOnPrimary;
  return (
    <PressableScale
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      pressedScale={0.92}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={8}
      style={[
        styles.icon,
        {
          width: size,
          height: size,
          backgroundColor: bg,
          borderColor: tone === 'surface' ? colors.border : bg,
          opacity: disabled ? 0.4 : 1,
        },
      ]}>
      <Icon name={icon} size={size * 0.48} tint={fg} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  lg: { minHeight: 54 },
  md: { minHeight: 48, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  label: { textAlign: 'center', flexShrink: 1 },
  icon: { borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
