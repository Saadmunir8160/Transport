import { Image, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { radius, useTheme } from '@azadmove/ui';
import { cityPhotos } from './cityPhotos';

/**
 * The picture on a city card: the city's real photograph when we have a
 * licensed one (see cityPhotos), else a small drawn illustration chosen by
 * the artwork key the admin set (valley, river, lake, pines, plains,
 * capital, heritage).
 */
export function CityArt({
  kind,
  city,
  size = 56,
  muted,
  square,
}: {
  kind: string;
  /** the city id; picks its photograph when there is one */
  city?: string;
  size?: number;
  muted?: boolean;
  /** a wide picture with square corners, for the top of a city tile */
  square?: boolean;
}) {
  const h = square ? Math.round(size * 0.72) : size;
  const { colors, name } = useTheme();
  const photo = city ? cityPhotos[city] : undefined;
  if (photo) {
    return (
      <Image
        source={photo.source}
        resizeMode="cover"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: size, height: h, borderRadius: square ? 0 : radius.md, opacity: muted ? 0.5 : 1 }}
      />
    );
  }
  const night = name === 'dark';
  const sky = night ? '#0E2034' : '#DCEFF2';
  const far = night ? '#1B2F49' : '#B8CFC6';
  const green = night ? '#123726' : '#5F9B76';
  const deep = night ? '#0B2A1C' : '#2E6B47';
  const water = night ? '#1F5F7A' : '#7FC4D2';
  const stone = night ? '#3B4C66' : '#E9E2CF';
  const accent = colors.accent;

  const art = (() => {
    switch (kind) {
      case 'river':
        return (
          <>
            <Path d="M0 60 L30 30 L50 46 L70 26 L100 56 L100 100 L0 100 Z" fill={green} />
            <Path
              d="M40 100 C48 80 70 76 62 62 C56 52 72 46 86 44 L92 46 C78 52 66 56 72 66 C80 80 62 90 58 100 Z"
              fill={water}
            />
          </>
        );
      case 'lake':
        return (
          <>
            <Path d="M0 58 L24 30 L42 48 L62 22 L100 60 L100 100 L0 100 Z" fill={far} />
            <Path d="M58 26 L62 22 L67 28 Z" fill="#FFFFFF" opacity={0.9} />
            <Rect x={0} y={66} width={100} height={34} fill={water} />
            <Path
              d="M10 78 H40 M54 86 H86"
              stroke="#FFFFFF"
              strokeOpacity={0.6}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </>
        );
      case 'pines':
        return (
          <>
            <Path d="M0 70 C30 56 60 60 100 66 L100 100 L0 100 Z" fill={green} />
            {[14, 32, 50, 68, 86].map((x, i) => (
              <Path
                key={x}
                d={`M${x} ${40 + (i % 2) * 8} L${x - 10} ${78} L${x + 10} ${78} Z`}
                fill={deep}
              />
            ))}
          </>
        );
      case 'plains':
        return (
          <>
            <Path d="M0 64 C30 58 70 60 100 56 L100 100 L0 100 Z" fill={green} />
            <Path d="M0 80 C30 74 70 78 100 72 L100 100 L0 100 Z" fill={deep} />
            <Path d="M50 100 L56 64" stroke={stone} strokeWidth={4} strokeLinecap="round" />
          </>
        );
      case 'capital':
        return (
          <>
            <Path d="M0 54 C30 40 60 44 100 50 L100 100 L0 100 Z" fill={far} />
            <Rect x={18} y={56} width={14} height={34} fill={stone} />
            <Rect x={38} y={44} width={18} height={46} fill={stone} />
            <Rect x={62} y={60} width={20} height={30} fill={stone} />
            <Rect x={0} y={88} width={100} height={12} fill={green} />
          </>
        );
      case 'heritage':
        return (
          <>
            <Rect x={0} y={84} width={100} height={16} fill={green} />
            <Path d="M30 84 V54 C30 40 70 40 70 54 V84 Z" fill={stone} />
            <Path d="M42 84 V62 C42 54 58 54 58 62 V84 Z" fill={sky} />
            <Rect x={22} y={48} width={6} height={36} fill={stone} />
            <Rect x={72} y={48} width={6} height={36} fill={stone} />
          </>
        );
      default: // valley
        return (
          <>
            <Path d="M0 56 L22 34 L40 48 L60 24 L80 44 L100 30 L100 100 L0 100 Z" fill={far} />
            <Path d="M57 28 L60 24 L64 30 Z" fill="#FFFFFF" opacity={0.9} />
            <Path d="M0 76 C30 62 60 66 100 72 L100 100 L0 100 Z" fill={green} />
            <Path
              d="M20 100 C36 86 60 84 72 76"
              stroke={stone}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
            />
          </>
        );
    }
  })();

  return (
    <View
      style={{
        width: size,
        height: h,
        borderRadius: square ? 0 : radius.md,
        overflow: 'hidden',
        opacity: muted ? 0.5 : 1,
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={h} viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice">
        <Rect x={0} y={0} width={100} height={100} fill={sky} />
        <Circle cx={80} cy={20} r={8} fill={night ? '#E9EFF7' : '#FFF4D6'} opacity={0.85} />
        {art}
        {night && <Circle cx={50} cy={90} r={1.6} fill={accent} />}
      </Svg>
    </View>
  );
}
