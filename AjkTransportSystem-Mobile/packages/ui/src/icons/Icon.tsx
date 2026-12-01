import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useLocale, useTheme } from '../providers';
import type { ThemeColors } from '../tokens';
import { iconPaths, type IconDef, type IconName } from './paths';

export interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof ThemeColors;
  /** raw colour, overrides `color` */
  tint?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
}

export function Icon({
  name,
  size = 24,
  color = 'text',
  tint,
  strokeWidth = 1.75,
  accessibilityLabel,
}: IconProps) {
  const { colors } = useTheme();
  const { isRTL } = useLocale();
  const def: IconDef = iconPaths[name];
  const stroke = tint ?? colors[color];
  const mirror = def.directional && isRTL;

  // accessibility props live on the wrapping View: react-native-svg forwards
  // unknown props straight to the DOM on web, which React warns about
  const a11y = accessibilityLabel
    ? { accessible: true, accessibilityLabel, accessibilityRole: 'image' as const }
    : { importantForAccessibility: 'no-hide-descendants' as const, accessibilityElementsHidden: true };

  return (
    <View style={{ width: size, height: size }} {...a11y}>
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={mirror ? { transform: [{ scaleX: -1 }] } : undefined}>
        {def.shapes.map((s, i) => (
          <Path
            key={i}
            d={s.d}
            fill={s.fill ? stroke : 'none'}
            stroke={s.fill ? 'none' : stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}

export type { IconName };
