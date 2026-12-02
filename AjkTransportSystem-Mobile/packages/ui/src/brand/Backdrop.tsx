import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../providers';

// Muzaffarabad from the hills, by haroonmughal on Flickr, CC BY 2.0
// (https://www.flickr.com/photos/37373811@N05/34105145190). Listed in the
// app's photo credits.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const VALLEY = require('./backdrop.jpg');

/**
 * The valley photograph at full strength for the top of the intro and city
 * screens, fading into `fadeTo` (the page colour) along its bottom edge.
 */
export function HeroPhoto({ width, height, fadeTo }: { width: number; height: number; fadeTo?: string }) {
  const { colors } = useTheme();
  const to = fadeTo ?? colors.background;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, overflow: 'hidden' }}>
      <Image source={VALLEY} style={{ width, height }} resizeMode="cover" />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={to} stopOpacity={0.7} />
            <Stop offset="0.35" stopColor={to} stopOpacity={0} />
            <Stop offset="0.65" stopColor={to} stopOpacity={0} />
            <Stop offset="1" stopColor={to} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#hero-fade)" />
      </Svg>
    </View>
  );
}

/**
 * The screen background: a real photograph of the Muzaffarabad valley across
 * the top, washed with the page colour so the title stays readable, fading
 * into the plain page below. Decorative only.
 */
export function Backdrop({ height = 280 }: { height?: number }) {
  const { colors, name } = useTheme();
  const { width } = useWindowDimensions();
  const night = name === 'dark';

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { height }]}>
      <Image source={VALLEY} style={{ width, height }} resizeMode="cover" />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="bd-wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.background} stopOpacity={night ? 0.45 : 0.3} />
            <Stop offset="0.55" stopColor={colors.background} stopOpacity={night ? 0.62 : 0.55} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#bd-wash)" />
      </Svg>
    </View>
  );
}
