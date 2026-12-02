import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../providers';
import { Text } from './Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Ring that empties over `seconds` - the time a driver has to answer a ride
 * offer. `secondsLeft` is shown in the middle and drives the colour change
 * to amber in the last 5 seconds.
 */
export function CountdownRing({ seconds, secondsLeft, size = 64 }: { seconds: number; secondsLeft: number; size?: number }) {
  const { colors } = useTheme();
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const progress = useSharedValue(1);

  useEffect(() => {
    progress.value = 1;
    progress.value = withTiming(0, { duration: seconds * 1000, easing: Easing.linear });
  }, [seconds, progress]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
  const urgent = secondsLeft <= 5;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="timer" accessibilityLabel={`${secondsLeft}`}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={4} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={urgent ? colors.warning : colors.accent}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[c, c]}
          animatedProps={props}
        />
      </Svg>
      <Text variant="heading" numeric>
        {secondsLeft}
      </Text>
    </View>
  );
}
