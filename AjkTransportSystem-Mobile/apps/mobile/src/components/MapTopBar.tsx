import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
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
import { cityName } from '@/services/cities';
import { useCities } from '@/state/city';
import { useInbox } from '@/state/inbox';

/**
 * The row floating at the top of the map screens: menu (or back), the
 * service city as a pill (tap to change it) and the alerts bell with the
 * real unread count.
 */
export function MapTopBar({ leading = 'menu' }: { leading?: 'menu' | 'back' }) {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { city } = useCities();
  const { unread } = useInbox();

  return (
    <View style={styles.bar}>
      {leading === 'back' ? (
        <IconButton
          icon="back"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
      ) : (
        <IconButton
          icon="menu"
          accessibilityLabel={t('nav.profile')}
          onPress={() => router.push('/profile')}
        />
      )}
      <View style={styles.center}>
        <PressableScale
          haptic
          onPress={() => router.push({ pathname: '/city', params: { change: '1' } })}
          accessibilityRole="button"
          accessibilityLabel={`${t('city.change')}: ${city ? cityName(city, lang) : ''}`}
          style={[
            styles.city,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              shadowColor: colors.shadow,
            },
          ]}
        >
          <Icon name="ridge" size={16} color="primary" />
          <Text variant="label" numberOfLines={1} style={{ maxWidth: 150 }}>
            {city ? cityName(city, lang) : t('city.change')}
          </Text>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" size={16} color="textMuted" />
          </View>
        </PressableScale>
      </View>
      <View>
        <IconButton
          icon="bell"
          accessibilityLabel={
            unread ? `${t('nav.notifications')} (${unread})` : t('nav.notifications')
          }
          onPress={() => router.push('/notifications')}
        />
        {unread > 0 && (
          <View
            style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.surface }]}
            pointerEvents="none"
          >
            <Text
              variant="caption"
              style={{ color: colors.textOnDanger, fontSize: 11, lineHeight: 14, fontWeight: '600' }}
            >
              {unread > 9 ? '9+' : unread}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  center: { flex: 1, alignItems: 'center' },
  city: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    elevation: 6,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  badge: {
    position: 'absolute',
    top: -2,
    end: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
});
