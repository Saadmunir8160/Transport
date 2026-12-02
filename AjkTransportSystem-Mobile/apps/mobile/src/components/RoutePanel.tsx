import { StyleSheet, View } from 'react-native';
import {
  Icon,
  IconButton,
  PressableScale,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';

interface StopRow {
  /** the place's name, or null for an empty row (shows the placeholder) */
  title: string | null;
  placeholder: string;
  onPress: () => void;
}

/**
 * Floating pickup / destination card over the map: a green pickup dot and a
 * destination pin joined by a dashed line, each row tappable to change it.
 * `action` adds a round button on the side (e.g. "choose on map").
 */
export function RoutePanel({
  pickup,
  dropoff,
  action,
}: {
  pickup: StopRow;
  dropoff: StopRow;
  action?: { icon: 'plus' | 'pin' | 'search'; label: string; onPress: () => void };
}) {
  const { t } = useLocale();
  const { colors } = useTheme();

  const row = (r: StopRow, kind: 'pickup' | 'dropoff') => (
    <PressableScale
      haptic
      pressedScale={0.99}
      onPress={r.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${kind === 'pickup' ? t('places.pickup') : t('ride.dropoff')}: ${r.title ?? r.placeholder}`}
      style={styles.row}
    >
      <View style={styles.markerCol}>
        {kind === 'pickup' ? (
          <View
            style={[
              styles.pickupDot,
              { borderColor: colors.accent, backgroundColor: colors.surface },
            ]}
          >
            <View style={[styles.pickupCore, { backgroundColor: colors.accent }]} />
          </View>
        ) : (
          <Icon name="dropoff" size={16} tint={colors.danger} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="caption" color="textMuted">
          {kind === 'pickup' ? t('places.pickup') : t('ride.dropoff')}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1} color={r.title ? 'text' : 'textMuted'}>
          {r.title ?? r.placeholder}
        </Text>
      </View>
    </PressableScale>
  );

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow },
      ]}
    >
      <View style={{ flex: 1 }}>
        {row(pickup, 'pickup')}
        {/* the dashed line between the two markers, and the divider between the rows */}
        <View style={styles.between}>
          <View style={styles.markerCol}>
            <View style={[styles.dash, { borderColor: colors.borderStrong }]} />
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
        </View>
        {row(dropoff, 'dropoff')}
      </View>
      {action && (
        <IconButton icon={action.icon} accessibilityLabel={action.label} onPress={action.onPress} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingStart: spacing.md,
    paddingEnd: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    elevation: 8,
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: 2,
  },
  markerCol: { width: 18, alignItems: 'center' },
  pickupDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupCore: { width: 4, height: 4, borderRadius: 2 },
  between: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, height: 10 },
  dash: { height: 14, borderStartWidth: 1.5, borderStyle: 'dashed' },
  divider: { flex: 1, height: StyleSheet.hairlineWidth },
});
