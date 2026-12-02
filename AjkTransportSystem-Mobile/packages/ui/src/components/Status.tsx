import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../providers';
import { radius, spacing, type ThemeColors } from '../tokens';
import { Icon, type IconName } from '../icons/Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type StatusTone = 'live' | 'neutral' | 'warning' | 'danger' | 'success';

const toneColors: Record<StatusTone, { bg: keyof ThemeColors; fg: keyof ThemeColors }> = {
  live: { bg: 'accentSoft', fg: 'accent' },
  success: { bg: 'accentSoft', fg: 'primary' },
  neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
  warning: { bg: 'warningSoft', fg: 'warning' },
  danger: { bg: 'dangerSoft', fg: 'danger' },
};

/** Breathing dot - only used for genuinely live data (fresh GPS). */
function LiveDot({ color }: { color: string }) {
  const pulse = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!reduceMotion) pulse.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [pulse, reduceMotion]);
  const halo = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 1.6 }],
  }));
  return (
    <View style={styles.dotWrap}>
      <Animated.View style={[styles.dot, { backgroundColor: color }, halo]} />
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
}

export function StatusPill({ label, tone = 'neutral', icon }: { label: string; tone?: StatusTone; icon?: IconName }) {
  const { colors } = useTheme();
  const c = toneColors[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colors[c.bg] }]} accessibilityRole="text" accessibilityLabel={label}>
      {tone === 'live' ? <LiveDot color={colors[c.fg]} /> : icon && <Icon name={icon} size={14} tint={colors[c.fg]} />}
      <Text variant="caption" style={{ color: colors[c.fg], fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );
}

/** Single-choice row of options, e.g. Fastest / Shortest, ride categories. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: colors.surfaceSunken }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onPress={() => onChange(o.value)}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={[
              styles.segmentItem,
              on && { backgroundColor: colors.primary, borderColor: colors.primary },
            ]}>
            {o.icon && <Icon name={o.icon} size={18} tint={on ? colors.textOnPrimary : colors.textMuted} />}
            <Text variant="label" style={{ color: on ? colors.textOnPrimary : colors.textMuted, fontWeight: on ? '700' : '500' }}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xxs + 1,
    borderRadius: radius.pill,
  },
  dotWrap: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
