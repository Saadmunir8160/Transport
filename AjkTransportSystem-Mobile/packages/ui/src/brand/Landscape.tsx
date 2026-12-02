import { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../providers';
import { useSvgId } from './svgId';
import { seededRandom } from './contours';

/**
 * Illustrated Azad Kashmir valley - layered ridges, snow peaks, a river with
 * a road along it and pine slopes. By day: pale sky and greens; at night:
 * navy sky, stars and a moon. Pure vectors, no photos, scales to any width.
 */
export function Landscape({ width, height, style, fadeTo }: { width: number; height: number; style?: StyleProp<ViewStyle>; fadeTo?: string }) {
  const { colors, name } = useTheme();
  const night = name === 'dark';
  const id_sky = useSvgId('sky');
  const id_river = useSvgId('river');
  const id_fade = useSvgId('fade');

  const p = night
    ? { skyTop: '#050B16', skyBottom: '#0E2034', far: '#1B2F49', mid: '#123726', near: '#0B2A1C', snow: '#C9D8EA', river: '#1F5F7A', road: '#3B4C66', glow: colors.accent }
    : { skyTop: '#DCEFF2', skyBottom: '#F3F8F5', far: '#B8CFC6', mid: '#5F9B76', near: '#2E6B47', snow: '#FFFFFF', river: '#7FC4D2', road: '#E9E2CF', glow: colors.accent };

  const stars = useMemo(() => {
    const rnd = seededRandom(7);
    return Array.from({ length: 34 }, () => ({ x: rnd() * 400, y: rnd() * 120, r: rnd() * 1.1 + 0.3, o: rnd() * 0.6 + 0.3 }));
  }, []);

  return (
    <View style={[{ width, height, overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={id_sky} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.skyTop} />
            <Stop offset="1" stopColor={p.skyBottom} />
          </LinearGradient>
          <LinearGradient id={id_river} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.river} stopOpacity={0.55} />
            <Stop offset="1" stopColor={p.river} stopOpacity={1} />
          </LinearGradient>
          <LinearGradient id={id_fade} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.6" stopColor={fadeTo ?? colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={fadeTo ?? colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={300} fill={`url(#${id_sky})`} />

        {night ? (
          <G>
            {stars.map((s, i) => (
              <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" opacity={s.o} />
            ))}
            <Circle cx={318} cy={52} r={13} fill="#E9EFF7" opacity={0.9} />
            <Circle cx={324} cy={47} r={12} fill={p.skyTop} />
          </G>
        ) : (
          <Circle cx={320} cy={58} r={22} fill="#FFF4D6" opacity={0.85} />
        )}

        {/* far snow range */}
        <Path d="M0 170 L40 120 L70 140 L110 88 L150 132 L190 96 L232 140 L270 104 L310 138 L350 92 L400 150 L400 300 L0 300 Z" fill={p.far} />
        <Path d="M98 104 L110 88 L122 104 L114 100 L108 107 Z M180 108 L190 96 L201 110 L193 106 L187 112 Z M340 106 L350 92 L362 108 L354 104 L347 111 Z" fill={p.snow} opacity={night ? 0.55 : 0.95} />

        {/* middle forested ridge */}
        <Path d="M0 210 C40 180 70 168 110 178 C150 188 170 160 210 162 C250 164 270 190 310 182 C350 174 372 160 400 168 L400 300 L0 300 Z" fill={p.mid} />

        {/* river with the road along it */}
        <Path d="M150 300 C170 262 230 252 214 228 C202 210 238 200 262 196 L276 198 C250 206 222 214 236 232 C254 256 206 270 196 300 Z" fill={`url(#${id_river})`} />
        <Path d="M120 300 C142 258 196 246 186 224 C178 206 214 194 244 190" fill="none" stroke={p.road} strokeWidth={5} strokeLinecap="round" />

        {/* near slopes with pines */}
        <Path d="M0 236 C30 222 60 226 96 240 C120 250 140 262 150 300 L0 300 Z" fill={p.near} />
        <Path d="M400 222 C366 218 330 232 300 252 C282 264 270 280 262 300 L400 300 Z" fill={p.near} />
        {[18, 34, 52, 70, 330, 350, 368, 386].map((x, i) => {
          const base = i < 4 ? 250 - i * 2 : 244 - (i - 4) * 3;
          return <Path key={x} d={`M${x} ${base - 26} L${x - 8} ${base} L${x + 8} ${base} Z`} fill={night ? '#082417' : '#1F5236'} />;
        })}

        {/* a soft glow on the road at night, like headlights in the valley */}
        {night && <Circle cx={186} cy={224} r={3} fill={p.glow} opacity={0.9} />}

        <Rect x={0} y={0} width={400} height={300} fill={`url(#${id_fade})`} />
      </Svg>
    </View>
  );
}
