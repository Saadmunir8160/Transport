import { useEffect, useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../providers';
import { generateContours } from './contours';

/**
 * Faint topographic texture behind onboarding, empty states and sheets.
 * Purely decorative: hidden from screen readers and never intercepts touches.
 */
export function ContourField({
  width,
  height,
  seed = 7,
  opacity = 0.07,
  style,
}: {
  width: number;
  height: number;
  seed?: number;
  opacity?: number;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const contours = useMemo(
    () => generateContours({ width, height, peaks: 2, rings: 7, seed }),
    [width, height, seed]
  );

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[StyleSheet.absoluteFill, style]}>
      <Svg width={width} height={height}>
        {contours.map((c, i) => (
          <Path key={i} d={c.d} fill="none" stroke={colors.contour} strokeOpacity={opacity} strokeWidth={1} />
        ))}
      </Svg>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function DrawingRing({ d, length, delay, color }: { d: string; length: number; delay: number; color: string }) {
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 0.5;
      return;
    }
    const timer = setTimeout(() => {
      progress.value = withRepeat(
        withTiming(1, { duration: 1600, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }),
        -1,
        true
      );
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, progress, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.value),
  }));

  return (
    <AnimatedPath
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeDasharray={[length, length]}
      animatedProps={animatedProps}
    />
  );
}

/**
 * The AZAD MOVE loader: contour lines that draw themselves, instead of a
 * spinner. Falls back to a static half-drawn state with "reduce motion" on.
 */
export function ContourLoader({ size = 64, accessibilityLabel }: { size?: number; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  const rings = useMemo(
    () => generateContours({ width: size, height: size, peaks: 1, rings: 3, step: size / 9, seed: 21 }),
    [size]
  );

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {rings.map((r, i) => (
          <DrawingRing
            key={i}
            d={r.d}
            length={r.length}
            delay={i * 220}
            color={i === rings.length - 1 ? colors.accent : colors.primary}
          />
        ))}
      </Svg>
    </View>
  );
}
