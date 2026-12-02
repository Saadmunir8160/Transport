import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../providers';
import { radius, spacing } from '../tokens';
import { ridgePath } from '../brand/contours';
import { Icon, type IconName } from '../icons/Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export function Card({
  children,
  style,
  tone = 'surface',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'sunken' | 'accent';
}) {
  const { colors } = useTheme();
  const bg = tone === 'sunken' ? colors.surfaceSunken : tone === 'accent' ? colors.accentSoft : colors.surface;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg, borderColor: tone === 'surface' ? colors.border : 'transparent' },
        style,
      ]}>
      {children}
    </View>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  trailing,
  onPress,
  showChevron = !!onPress,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
}) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.row}>
      {icon && (
        <View style={[styles.rowIcon, { backgroundColor: colors.surfaceSunken }]}>
          <Icon name={icon} size={20} />
        </View>
      )}
      <View style={styles.rowText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle && (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {trailing}
      {showChevron && <Icon name="chevron" size={18} color="textMuted" />}
    </View>
  );
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} pressedScale={0.985} accessibilityRole="button" accessibilityLabel={title}>
      {body}
    </PressableScale>
  );
}

/** Thin mountain-ridge line used between sections instead of a flat rule. */
export function RidgeDivider({ width = 96, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.divider, style]} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={width} height={8}>
        <Path d={ridgePath(width, 7, 4)} stroke={colors.borderStrong} strokeWidth={1.2} fill="none" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted" style={{ flex: 1 }}>
        {title}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  rowIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  divider: { alignItems: 'center', paddingVertical: spacing.sm },
  section: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
});
