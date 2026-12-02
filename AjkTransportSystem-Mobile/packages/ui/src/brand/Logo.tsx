import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { palette } from '../tokens';
import { Text } from '../components/Text';
import { useLocale } from '../providers';

// The mark: a ridge line whose two peaks read as an "A" and an "M", with a
// river running underneath - the road follows the river, as it does in AJK.
export const LOGO_RIDGE = 'M8 31L18.5 13l6 9.5 5-7.5L40 31';
export const LOGO_RIVER = 'M9 37.5c5.5-3.2 10.5 2.8 16 0s10.5-3 15 0';

export function LogoMark({ size = 48, inverted = false }: { size?: number; inverted?: boolean }) {
  const bg = inverted ? palette.paper : palette.forest900;
  const ridge = inverted ? palette.forest900 : palette.paper;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="AJK Transport">
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Rect x={0} y={0} width={48} height={48} rx={13} fill={bg} />
        <Path d={LOGO_RIDGE} fill="none" stroke={ridge} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={LOGO_RIVER} fill="none" stroke={palette.emerald500} strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  const { t } = useLocale();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }}>
      <LogoMark size={size} />
      <Text variant="title" style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }}>
        {t('common.appName')}
      </Text>
    </View>
  );
}
