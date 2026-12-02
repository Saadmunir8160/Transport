import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../providers';
import { useSvgId } from './svgId';

export type VehicleKind = 'bike' | 'rickshaw' | 'car' | 'car_ac';

/**
 * Side-view illustrations of the four AZAD MOVE vehicle types, used on the
 * ride-choice cards instead of stock photos. Silver bodies read on both the
 * white and the navy theme; the accent colour marks the AC model.
 */
export function VehicleArt({ kind, width = 92 }: { kind: VehicleKind; width?: number }) {
  const { colors, name } = useTheme();
  const night = name === 'dark';
  const body = night ? '#C9D3DF' : '#E4E9EE';
  const shade = night ? '#8E9BAD' : '#B5BFC9';
  const glass = night ? '#24344D' : '#3E5568';
  const tyre = night ? '#05080F' : '#1E2326';
  const rim = night ? '#7C8899' : '#9AA3AB';
  const height = width * (56 / 120);
  const id_body = useSvgId('body');

  const wheel = (cx: number, r = 8.5) => (
    <G key={cx}>
      <Circle cx={cx} cy={45} r={r} fill={tyre} />
      <Circle cx={cx} cy={45} r={r * 0.5} fill={rim} />
      <Circle cx={cx} cy={45} r={r * 0.18} fill={tyre} />
    </G>
  );

  return (
    // decorative: hidden from TalkBack on the wrapper (SVG elements must not get RN accessibility props on web)
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={width} height={height} viewBox="0 0 120 56">
      <Defs>
        <LinearGradient id={id_body} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={body} />
          <Stop offset="1" stopColor={shade} />
        </LinearGradient>
      </Defs>
      {/* ground shadow */}
      <Rect x={14} y={51} width={92} height={3} rx={1.5} fill={night ? '#000' : '#0F3324'} opacity={night ? 0.5 : 0.12} />

      {(kind === 'car' || kind === 'car_ac') && (
        <G>
          <Path d="M8 40 C8 33 12 31 20 30 L36 28 L48 18 C51 15.5 54 15 60 15 L80 15 C86 15 89 16.5 93 20 L102 28 L108 30 C112 31 114 34 114 38 L114 42 C114 44 113 45 111 45 L8 45 Z" fill={`url(#${id_body})`} />
          <Path d="M50 20 C52 18 54 17.5 58 17.5 L66 17.5 L66 28 L41 28 Z" fill={glass} />
          <Path d="M69 17.5 L80 17.5 C84.5 17.5 87 18.5 90 21.5 L96 28 L69 28 Z" fill={glass} />
          <Path d="M10 34 L18 33" stroke="#F4D06F" strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M108 33.5 L113 34.5" stroke="#E2574C" strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M66 30 L66 42" stroke={shade} strokeWidth={0.8} />
          {wheel(30)}
          {wheel(92)}
          {kind === 'car_ac' && (
            <G>
              <Circle cx={60} cy={8} r={6.5} fill={colors.accent} />
              <Path d="M60 4 L60 12 M56.5 6 L63.5 10 M56.5 10 L63.5 6" stroke={night ? '#04140E' : '#FFFFFF'} strokeWidth={1.3} strokeLinecap="round" />
            </G>
          )}
        </G>
      )}

      {kind === 'rickshaw' && (
        <G>
          <Path d="M30 44 L30 22 C30 16 34 13 42 13 L86 13 C92 13 96 16 96 22 L96 44 Z" fill={colors.accent} opacity={night ? 0.85 : 0.9} />
          <Path d="M34 18 L60 18 L60 33 L34 33 Z" fill={glass} opacity={0.85} />
          <Path d="M64 18 L90 18 L90 33 L64 33 Z" fill={glass} opacity={0.6} />
          <Path d="M96 30 L108 34 L108 44 L96 44 Z" fill={`url(#${id_body})`} />
          <Path d="M24 44 L100 44" stroke={shade} strokeWidth={2} />
          {wheel(36, 7.5)}
          {wheel(88, 7.5)}
          {wheel(106, 6)}
        </G>
      )}

      {kind === 'bike' && (
        <G>
          <Path d="M40 36 L56 26 L76 26 L84 34 L66 36 Z" fill={`url(#${id_body})`} />
          <Path d="M56 26 L50 18 L58 18" fill="none" stroke={shade} strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M76 26 L82 20 L90 20" fill="none" stroke={rim} strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M60 24 C62 20 70 20 74 24 Z" fill={colors.accent} />
          <Path d="M34 45 L48 34 M88 45 L82 32" stroke={rim} strokeWidth={2.2} strokeLinecap="round" />
          {wheel(34, 9.5)}
          {wheel(88, 9.5)}
        </G>
      )}
    </Svg>
    </View>
  );
}
