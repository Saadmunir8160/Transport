import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../providers';
import { Text } from '../components/Text';
import { spacing } from '../tokens';

/**
 * Vertical "from → to" summary used on ride and booking cards: two stops
 * joined by a gently winding river line instead of a straight dotted line.
 */
export function RiverRoute({ from, to, height = 56 }: { from: string; to: string; height?: number }) {
  const { colors } = useTheme();
  const w = 16;
  const top = 7;
  const bottom = height - 7;
  const mid = (top + bottom) / 2;
  const river = `M${w / 2} ${top + 6} C${w} ${mid - 8}, 0 ${mid + 8}, ${w / 2} ${bottom - 6}`;

  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, minHeight: height }}>
      <Svg width={w} height={height}>
        <Path d={river} stroke={colors.accent} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Circle cx={w / 2} cy={top} r={5} stroke={colors.primary} strokeWidth={2} fill={colors.surface} />
        <Circle cx={w / 2} cy={bottom} r={5} fill={colors.primary} />
      </Svg>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {from}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1}>
          {to}
        </Text>
      </View>
    </View>
  );
}
