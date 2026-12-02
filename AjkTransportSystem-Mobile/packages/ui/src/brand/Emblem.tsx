import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useLocale, useTheme } from '../providers';
import { useSvgId } from './svgId';
import { fontFamily } from '../tokens';
import { Text } from '../components/Text';

/**
 * Brand emblem: two Kashmir peaks with snow lines, a road winding up the
 * valley between them and a location pin above - "a ride to anywhere in the
 * mountains". Drawn as vectors so it is crisp at any size and follows the theme
 * (forest greens by day, neon emerald at night).
 */
export function Emblem({ size = 72, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  const { colors, name } = useTheme();
  const night = name === 'dark';
  const peakFar = night ? '#13B880' : '#2E9A68';
  const peakNear = night ? colors.primary : colors.primary;
  const road = night ? '#F4E9CF' : '#FFFFFF';
  const pin = night ? '#E8A33C' : colors.primary;
  const id_peakNear = useSvgId('peakNear');
  const id_peakFar = useSvgId('peakFar');
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel="AJK Transport">
      <Svg width={size} height={size * 0.82} viewBox="0 0 100 82">
        <Defs>
          <LinearGradient id={id_peakNear} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={peakNear} stopOpacity={1} />
            <Stop offset="1" stopColor={peakNear} stopOpacity={0.82} />
          </LinearGradient>
          <LinearGradient id={id_peakFar} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={peakFar} stopOpacity={0.95} />
            <Stop offset="1" stopColor={peakFar} stopOpacity={0.6} />
          </LinearGradient>
        </Defs>
        {/* far peak (right) and near peak (left) */}
        <Path d="M38 74 L66 30 L76 42 L82 36 L98 74 Z" fill={`url(#${id_peakFar})`} />
        <Path d="M2 74 L34 22 L46 40 L52 33 L74 74 Z" fill={`url(#${id_peakNear})`} />
        {/* snow lines */}
        <Path d="M27.5 32.5 L34 22 L40 31.5 L36 29.5 L33 33 L30.5 30.5 Z" fill={night ? '#DFFBF0' : '#FFFFFF'} opacity={0.92} />
        <Path d="M61 38 L66 30 L70.6 37 L67.6 35.6 L65 38.6 Z" fill={night ? '#DFFBF0' : '#FFFFFF'} opacity={0.85} />
        {/* the road winding up the valley */}
        <Path d="M44 80 C30 72 64 66 50 58 S40 50 47 45" fill="none" stroke={road} strokeWidth={6} strokeLinecap="round" />
        <Path d="M44 80 C30 72 64 66 50 58 S40 50 47 45" fill="none" stroke={colors.primary} strokeOpacity={0.35} strokeWidth={1.2} strokeDasharray="3 3" strokeLinecap="round" />
        {/* location pin */}
        <Path d="M50 2c-6.4 0-11.5 5-11.5 11.2 0 8.4 11.5 19.3 11.5 19.3s11.5-10.9 11.5-19.3C61.5 7 56.4 2 50 2z" fill={pin} />
        <Circle cx={50} cy={13} r={4.4} fill={night ? colors.background : '#FFFFFF'} />
      </Svg>
    </View>
  );
}

/**
 * "AJK TRANSPORT" wordmark: AJK in the text colour, TRANSPORT in the accent colour,
 * with the tagline below. Always drawn left-to-right (it is a brand name),
 * the tagline follows the language.
 */
export function Wordmark({ size = 34, tagline = true, align = 'center' }: { size?: number; tagline?: boolean; align?: 'center' | 'start' }) {
  const { colors } = useTheme();
  const { t } = useLocale();
  return (
    <View style={{ alignItems: align === 'center' ? 'center' : 'flex-start', gap: 4 }}>
      <View style={{ flexDirection: 'row', direction: 'ltr' }}>
        <Text style={{ fontFamily: fontFamily.displayHeavy, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.5, color: colors.text, fontStyle: 'italic' }}>AJK </Text>
        <Text style={{ fontFamily: fontFamily.displayHeavy, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.5, color: colors.accent, fontStyle: 'italic' }}>TRANSPORT</Text>
      </View>
      {tagline && (
        <Text variant="label" color="textMuted" align={align === 'center' ? 'center' : undefined}>
          {t('brand.tagline')}
        </Text>
      )}
    </View>
  );
}
