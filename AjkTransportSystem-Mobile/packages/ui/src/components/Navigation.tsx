import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { useLocale, useTheme } from '../providers';
import { radius, spacing } from '../tokens';
import { Icon, type IconName } from '../icons/Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

// ---------------------------------------------------------------- bottom navigation

export interface NavItem {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  /** small count badge, e.g. unread notifications */
  badge?: number;
}

/** Bottom tab bar of the main screens (Home, Bookings, Notifications, Profile). */
export function BottomNav({ items, active, bottomInset = 0 }: { items: NavItem[]; active: string; bottomInset?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.nav, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(bottomInset, spacing.sm) }]} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <PressableScale
            key={it.key}
            onPress={on ? undefined : it.onPress}
            haptic
            pressedScale={0.94}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={it.badge ? `${it.label}, ${it.badge}` : it.label}
            style={styles.navItem}>
            <View style={[styles.navPill, on && { backgroundColor: colors.accentSoft }]}>
              <Icon name={it.icon} size={22} tint={on ? colors.primary : colors.textMuted} strokeWidth={on ? 2.1 : 1.8} />
              {!!it.badge && (
                <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.surface }]}>
                  <Text style={{ color: colors.textOnDanger, fontSize: 11, lineHeight: 14, fontWeight: '600' }}>{it.badge > 9 ? '9+' : it.badge}</Text>
                </View>
              )}
            </View>
            <Text variant="caption" style={{ color: on ? colors.primary : colors.textMuted, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
              {it.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- avatar

/** Initials in a circle - no stock photos of people. */
export function Avatar({ name, size = 48, tone = 'accent' }: { name: string; size?: number; tone?: 'accent' | 'primary' }) {
  const { colors } = useTheme();
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || '?';
  const bg = tone === 'primary' ? colors.primary : colors.accentSoft;
  const fg = tone === 'primary' ? colors.textOnPrimary : colors.primary;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface }} accessibilityElementsHidden>
      <Text style={{ color: fg, fontSize: size * 0.36, lineHeight: size * 0.46, fontWeight: '600' }}>{initials}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- step tracker

/**
 * Trip progress: "On the way → Reached → Trip started". `current` is the
 * index of the step in progress; steps before it are done.
 */
export function StepTracker({ steps, current }: { steps: string[]; current: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.steps} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length, now: current + 1, text: steps[current] }}>
      {steps.map((label, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <View key={label} style={styles.step}>
            <View style={styles.stepTrack}>
              {/* both half-lines always take space so every dot sits in the middle of its column */}
              <View style={[styles.stepLine, { backgroundColor: i === 0 ? 'transparent' : i <= current ? colors.accent : colors.border }]} />
              <View
                style={[
                  styles.stepDot,
                  {
                    borderColor: done || now ? colors.accent : colors.borderStrong,
                    backgroundColor: done ? colors.accent : colors.surface,
                  },
                ]}>
                {now && <View style={[styles.stepCore, { backgroundColor: colors.accent }]} />}
                {done && <Icon name="check" size={12} tint={colors.textOnPrimary} strokeWidth={3} />}
              </View>
              <View style={[styles.stepLine, { backgroundColor: i === steps.length - 1 ? 'transparent' : i < current ? colors.accent : colors.border }]} />
            </View>
            <Text variant="caption" align="center" style={{ color: now ? colors.text : colors.textMuted, fontWeight: now ? '700' : '500' }}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- switch

/** On/off switch with the label read by TalkBack, e.g. "Go online". */
export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { colors } = useTheme();
  const { isRTL } = useLocale();
  // in Urdu the whole layout is mirrored, so "on" is at the start side (left)
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(value ? (isRTL ? -22 : 22) : 0, { duration: 180 }) }] }));
  return (
    <PressableScale
      onPress={() => !disabled && onChange(!value)}
      haptic
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      // the 30 dp track reaches the 48 dp touch target through its slop
      hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
      style={[styles.toggle, { backgroundColor: value ? colors.accent : colors.borderStrong, opacity: disabled ? 0.5 : 1 }]}>
      <Animated.View style={[styles.knob, { backgroundColor: '#FFFFFF' }, knob]} />
    </PressableScale>
  );
}

// ---------------------------------------------------------------- flags

/** Small flags for the language choice: Union Jack for English, Pakistan for Urdu. */
export function Flag({ lang, width = 30 }: { lang: 'en' | 'ur'; width?: number }) {
  const h = width * 0.66;
  if (lang === 'ur') {
    return (
      <Svg width={width} height={h} viewBox="0 0 30 20">
        <Rect width={30} height={20} rx={3} fill="#01411C" />
        <Rect width={7.5} height={20} fill="#FFFFFF" />
        <Path d="M21.6 4.6a6.4 6.4 0 1 0 2.4 9.6 5.2 5.2 0 1 1-2.4-9.6z" fill="#FFFFFF" />
        <Path d="M22.6 6.4l.5 1.5 1.6 0-1.3.9.5 1.5-1.3-.9-1.3.9.5-1.5-1.3-.9 1.6 0z" fill="#FFFFFF" />
      </Svg>
    );
  }
  return (
    <Svg width={width} height={h} viewBox="0 0 30 20">
      <Rect width={30} height={20} rx={3} fill="#012169" />
      <Path d="M0 0 L30 20 M30 0 L0 20" stroke="#FFFFFF" strokeWidth={4} />
      <Path d="M0 0 L30 20 M30 0 L0 20" stroke="#C8102E" strokeWidth={1.4} />
      <Path d="M15 0 V20 M0 10 H30" stroke="#FFFFFF" strokeWidth={6} />
      <Path d="M15 0 V20 M0 10 H30" stroke="#C8102E" strokeWidth={3.4} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs },
  navItem: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
  navPill: { width: 56, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, end: 8, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: spacing.xs },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepLine: { flex: 1, height: 3, borderRadius: 2 },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  stepCore: { width: 9, height: 9, borderRadius: 5 },
  toggle: { width: 52, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
});
