import { useCallback, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useLocale, useTheme } from '../providers';
import { motion, radius, readableColumn, spacing } from '../tokens';
import { RidgeHandle } from './BottomSheet';
import { SheetPhoto } from '../brand/Backdrop';

const settle = Easing.bezier(...motion.easing);
const SNAP_VELOCITY = 700;

/**
 * A sheet that stays on top of a full-screen map (not modal): drag the ridge
 * handle, or tap it, to switch between open (all content) and collapsed
 * (only `peek` pixels visible) so more of the map shows. `onVisibleHeight`
 * reports how much of the screen it covers, for the map's bottom inset.
 */
export function DraggableSheet({
  peek = 150,
  children,
  footer,
  onVisibleHeight,
  style,
}: {
  peek?: number;
  children: ReactNode;
  /** always visible under the content (e.g. the bottom navigation) */
  footer?: ReactNode;
  onVisibleHeight?: (h: number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const { t } = useLocale();
  const reduceMotion = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState(0);
  const offset = useSharedValue(0); // px moved down from fully open
  const range = useSharedValue(0); // how far it can move down
  const start = useSharedValue(0); // offset when the drag began

  const report = useCallback(
    (isCollapsed: boolean) => {
      setCollapsed(isCollapsed);
      if (height) onVisibleHeight?.(isCollapsed ? Math.min(height, peek) : height);
    },
    [height, peek, onVisibleHeight]
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (Math.abs(h - height) < 1) return;
    setHeight(h);
    range.value = Math.max(0, h - peek);
    offset.value = collapsed ? range.value : 0;
    onVisibleHeight?.(collapsed ? Math.min(h, peek) : h);
  };

  const snap = (toCollapsed: boolean) => {
    offset.value = reduceMotion
      ? toCollapsed
        ? range.value
        : 0
      : withTiming(toCollapsed ? range.value : 0, { duration: motion.sheet, easing: settle });
    report(toCollapsed);
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onActivate: () => {
      'worklet';
      start.value = offset.value;
    },
    onUpdate: (e) => {
      'worklet';
      offset.value = Math.min(range.value + 12, Math.max(-12, start.value + e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      const down =
        e.velocityY > SNAP_VELOCITY ||
        (e.velocityY > -SNAP_VELOCITY && offset.value > range.value / 2);
      offset.value = withSpring(down ? range.value : 0, { damping: 24, stiffness: 240 });
      scheduleOnRN(report, down);
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        styles.sheet,
        { backgroundColor: colors.surfaceRaised, shadowColor: colors.shadow },
        style,
        sheetStyle,
      ]}
    >
      <SheetPhoto />
      <GestureDetector gesture={pan}>
        <Pressable
          onPress={() => snap(!collapsed)}
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          accessibilityLabel={collapsed ? t('common.next') : t('common.close')}
          // the 30 dp handle row reaches a 48 dp touch target through its slop
          hitSlop={{ top: 10, bottom: 8 }}
          style={styles.grip}
        >
          <RidgeHandle />
        </Pressable>
      </GestureDetector>
      <View style={styles.body}>{children}</View>
      {footer}
    </Animated.View>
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
    elevation: 12,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
  },
  grip: { paddingTop: spacing.xs },
  body: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: spacing.lg },
});
