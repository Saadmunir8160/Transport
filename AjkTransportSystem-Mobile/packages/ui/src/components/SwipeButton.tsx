import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { useLocale, useTheme } from '../providers';
import { radius, spacing } from '../tokens';
import { Icon } from '../icons/Icon';
import { Text } from './Text';

const THUMB = 52;
const PAD = 4;

/**
 * Slide-to-confirm for actions a driver must not trigger by accident while
 * the phone sits in a dashboard holder (start trip, complete trip).
 * Screen-reader users get a normal "activate" action instead of the swipe.
 * Works in Urdu too: the thumb starts on the right and slides left.
 */
export function SwipeButton({
  label,
  onComplete,
  tone = 'primary',
  disabled,
}: {
  label: string;
  onComplete: () => void;
  tone?: 'primary' | 'danger';
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { isRTL } = useLocale();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const max = Math.max(1, width - THUMB - PAD * 2);
  const dir = isRTL ? -1 : 1;
  const bg = tone === 'danger' ? colors.danger : colors.primary;

  const fire = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onComplete();
  };

  const pan = usePanGesture({
    enabled: !disabled && width > 0,
    activeOffsetX: [-6, 6],
    onUpdate: (e) => {
      'worklet';
      x.value = Math.min(max, Math.max(0, e.translationX * dir));
    },
    onDeactivate: () => {
      'worklet';
      if (x.value > max * 0.85) {
        // snap to the end, then return so the same button can be reused on the next step
        x.value = withSequence(withTiming(max, { duration: 120 }), withDelay(500, withTiming(0, { duration: 220 })));
        scheduleOnRN(fire);
      } else {
        x.value = withSpring(0, { damping: 18, stiffness: 220 });
      }
    },
  });

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * dir }] }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, max * 0.6], [1, 0], 'clamp') }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && !disabled && fire()}
      style={[styles.track, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.labelWrap, labelStyle]} pointerEvents="none">
        <Text variant="bodyStrong" style={{ color: colors.textOnPrimary }}>
          {label}
        </Text>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.thumb, { backgroundColor: colors.textOnPrimary }, thumb]}>
          <Icon name="forward" size={24} tint={bg} strokeWidth={2.2} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: THUMB + PAD * 2, borderRadius: radius.pill, padding: PAD, justifyContent: 'center' },
  labelWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: THUMB + spacing.md },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2, alignItems: 'center', justifyContent: 'center' },
});
