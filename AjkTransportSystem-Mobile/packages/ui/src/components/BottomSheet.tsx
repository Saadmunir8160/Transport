import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useLocale, useTheme } from '../providers';
import { motion, radius, readableColumn, spacing } from '../tokens';
import { SheetPhoto } from '../brand/Backdrop';

const settle = Easing.bezier(...motion.easing);
const CLOSE_DISTANCE = 0.3; // fraction of sheet height
const CLOSE_VELOCITY = 900;

/** The AZAD MOVE sheet handle: a small ridge instead of the usual grey pill. */
export function RidgeHandle() {
  const { colors } = useTheme();
  return (
    <View style={styles.handle} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={44} height={10}>
        <Path
          d="M2 8L12 3l7 4.5 6-5 7 4L42 8"
          stroke={colors.borderStrong}
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

/**
 * Modal bottom sheet. Render it last inside a full-screen container.
 * Drag down, tap the dimmed map, or press Android Back to dismiss.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  accessibilityLabel,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState(0);
  const offset = useSharedValue(1000); // px below its resting position
  const sheetHeight = useSharedValue(1000);

  const unmount = useCallback(() => setMounted(false), []);

  // mount first, animate in once the height is known
  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  // Android Back closes the sheet first instead of leaving the screen behind it
  useEffect(() => {
    // a hardware Back key exists only on Android (the web build has none and warns)
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  useEffect(() => {
    if (!mounted || height === 0) return;
    const duration = reduceMotion ? 0 : motion.sheet;
    if (visible) {
      offset.value = withTiming(0, { duration, easing: settle });
    } else {
      offset.value = withTiming(height, { duration: duration * 0.8, easing: settle }, (done) => {
        if (done) scheduleOnRN(unmount);
      });
    }
  }, [visible, mounted, height, offset, reduceMotion, unmount]);

  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (height === 0) offset.value = h;
    sheetHeight.value = h;
    setHeight(h);
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onUpdate: (e) => {
      'worklet';
      // resist dragging upwards, follow the finger downwards
      offset.value = e.translationY < 0 ? e.translationY * 0.15 : e.translationY;
    },
    onDeactivate: (e) => {
      'worklet';
      const shouldClose =
        e.translationY > sheetHeight.value * CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY;
      if (shouldClose) {
        scheduleOnRN(onClose);
      } else {
        offset.value = withSpring(0, { damping: 22, stiffness: 260 });
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(offset.value, -12) }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [0, sheetHeight.value], [1, 0], 'clamp'),
  }));

  if (!mounted) return null;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={onLayout}
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceRaised,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm,
            },
            sheetStyle,
          ]}>
          <SheetPhoto height={150} />
          <RidgeHandle />
          <View style={styles.content}>{children}</View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    borderTopStartRadius: radius.sheet,
    borderTopEndRadius: radius.sheet,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    gap: spacing.md,
    // the shadow sits above the sheet, so it also reads on a dark map
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 16,
  },
  handle: { alignItems: 'center', paddingVertical: spacing.sm },
  content: { ...readableColumn, gap: spacing.md },
});
