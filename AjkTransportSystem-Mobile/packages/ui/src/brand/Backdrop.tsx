import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../providers';
import { radius } from '../tokens';
import { useSvgId } from './svgId';

const styles = StyleSheet.create({
  sheetPhoto: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    overflow: 'hidden',
    borderTopStartRadius: radius.sheet,
    borderTopEndRadius: radius.sheet,
  },
});

// Muzaffarabad from the hills, by haroonmughal on Flickr, CC BY 2.0
// (https://www.flickr.com/photos/37373811@N05/34105145190). Listed in the
// app's photo credits.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const VALLEY = require('./backdrop.jpg');

// each wash gets its own gradient id (see svgId.ts)
const useGradientId = useSvgId;

/**
 * The valley photograph at full strength for the top of the intro and city
 * screens, fading into `fadeTo` (the page colour) along its bottom edge.
 */
export function HeroPhoto({ width, height, fadeTo }: { width: number; height: number; fadeTo?: string }) {
  const { colors } = useTheme();
  const to = fadeTo ?? colors.background;
  const id = useGradientId('hero');
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, overflow: 'hidden' }}>
      {/* the photo stops inside the fully covered band, so its last row never shows as a line */}
      <Image source={VALLEY} style={{ width, height: Math.round(height * 0.96) }} resizeMode="cover" />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={to} stopOpacity={0.7} />
            <Stop offset="0.35" stopColor={to} stopOpacity={0} />
            <Stop offset="0.6" stopColor={to} stopOpacity={0} />
            <Stop offset="0.75" stopColor={to} stopOpacity={0.35} />
            <Stop offset="0.85" stopColor={to} stopOpacity={0.7} />
            <Stop offset="0.9" stopColor={to} stopOpacity={0.93} />
            <Stop offset="0.94" stopColor={to} stopOpacity={1} />
            <Stop offset="1" stopColor={to} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * The valley across the top of a sheet (the panels over the map and the
 * pop-up sheets), fading into the sheet colour so the content stays plain to
 * read. Clipped to the sheet's rounded corners; decorative only.
 */
export function SheetPhoto({ height = 170 }: { height?: number }) {
  const { colors, name } = useTheme();
  const night = name === 'dark';
  const to = colors.surfaceRaised;
  const id = useGradientId('sheet');
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sheetPhoto, { height }]}>
      <Image source={VALLEY} style={{ width: '100%', height: Math.round(height * 0.96) }} resizeMode="cover" />
      <Svg width="100%" height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={to} stopOpacity={night ? 0.55 : 0.48} />
            <Stop offset="0.3" stopColor={to} stopOpacity={night ? 0.68 : 0.64} />
            <Stop offset="0.5" stopColor={to} stopOpacity={0.8} />
            <Stop offset="0.7" stopColor={to} stopOpacity={0.9} />
            <Stop offset="0.85" stopColor={to} stopOpacity={0.97} />
            <Stop offset="0.93" stopColor={to} stopOpacity={1} />
            <Stop offset="1" stopColor={to} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * The screen background: a real photograph of the Muzaffarabad valley across
 * the top, washed with the page colour so the title stays readable, fading
 * into the plain page below. Decorative only.
 */
export function Backdrop({ height = 280, band = false }: { height?: number; band?: boolean }) {
  const { colors, name } = useTheme();
  const { width } = useWindowDimensions();
  const night = name === 'dark';
  // band: a short, clear strip behind a screen's title only; the content below sits on the plain page
  const stops: [number, number][] = band
    ? [
        [0, night ? 0.42 : 0.22],
        [0.45, night ? 0.5 : 0.36],
        [0.66, night ? 0.68 : 0.6],
        [0.8, 0.84],
        [0.9, 0.95],
        [0.95, 1],
        [1, 1],
      ]
    : [
        [0, night ? 0.5 : 0.34],
        [0.12, night ? 0.58 : 0.46],
        [0.26, night ? 0.74 : 0.7],
        [0.4, night ? 0.82 : 0.8],
        [0.55, night ? 0.88 : 0.87],
        [0.7, 0.93],
        [0.82, 0.97],
        [0.92, 1],
        [1, 1],
      ];
  const id = useGradientId(band ? 'band' : 'wash');

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { height }]}>
      <Image source={VALLEY} style={{ width, height: Math.round(height * 0.96) }} resizeMode="cover" />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          {/* page: the photo shows clearly in the top strip; where body text sits the wash is
              strong enough for small grey text, then it eases out with no seam */}
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {stops.map(([offset, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={colors.background} stopOpacity={opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
