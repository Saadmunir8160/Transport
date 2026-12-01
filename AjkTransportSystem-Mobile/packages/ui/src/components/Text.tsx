import { Children, isValidElement, type ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { hasArabicScript } from '@azadmove/i18n';
import { useLocale, useTheme } from '../providers';
import {
  fontFamily,
  lineHeightRatio,
  textVariants,
  urduSizeBoost,
  type TextVariant,
  type ThemeColors,
} from '../tokens';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: keyof ThemeColors;
  align?: 'start' | 'center' | 'end';
  /** tabular figures for fares, times, plates - digits don't jump around */
  numeric?: boolean;
  children?: ReactNode;
}

function plainText(children: ReactNode): string {
  let out = '';
  Children.forEach(children, (child) => {
    if (typeof child === 'string' || typeof child === 'number') out += child;
    else if (isValidElement<{ children?: ReactNode }>(child)) out += plainText(child.props.children);
  });
  return out;
}

/**
 * The only text component the apps use.
 *
 * The font is chosen from the *content*, not the UI language: an English place
 * name inside an Urdu screen keeps the Latin font, and Urdu text always gets
 * Nastaliq with its taller line height. Alignment follows the UI direction.
 */
export function Text({
  variant = 'body',
  color = 'text',
  align = 'start',
  numeric,
  style,
  children,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  const { isRTL } = useLocale();
  const spec = textVariants[variant];
  const urdu = hasArabicScript(plainText(children));

  const size = urdu ? spec.size * urduSizeBoost : spec.size;
  const textAlign: TextStyle['textAlign'] =
    align === 'center' ? 'center' : (align === 'start') !== isRTL ? 'left' : 'right';

  const base: TextStyle = {
    color: colors[color],
    fontFamily: fontFamily[urdu ? spec.urdu : spec.latin],
    fontSize: size,
    lineHeight: Math.round(size * (urdu ? lineHeightRatio.urdu : lineHeightRatio.latin)),
    letterSpacing: urdu ? 0 : spec.letterSpacing,
    textTransform: spec.upper && !urdu ? 'uppercase' : 'none',
    textAlign,
    writingDirection: urdu ? 'rtl' : 'ltr',
    fontVariant: numeric ? ['tabular-nums'] : undefined,
  };

  return (
    <RNText style={[base, style]} {...rest}>
      {children}
    </RNText>
  );
}
