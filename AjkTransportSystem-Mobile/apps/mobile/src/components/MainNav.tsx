import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, useLocale } from '@azadmove/ui';
import { useInbox } from '@/state/inbox';

export type MainTab = 'home' | 'bookings' | 'notifications' | 'profile';

const PATH: Record<MainTab, '/home' | '/history' | '/notifications' | '/profile'> = {
  home: '/home',
  bookings: '/history',
  notifications: '/notifications',
  profile: '/profile',
};

/** Bottom tabs of the four main passenger screens; the alerts tab shows unread notifications. */
export function MainNav({ active }: { active: MainTab }) {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { unread } = useInbox();
  const go = (tab: MainTab) => () => router.replace(PATH[tab]);
  return (
    <BottomNav
      active={active}
      bottomInset={insets.bottom}
      items={[
        { key: 'home', icon: 'home', label: t('nav.home'), onPress: go('home') },
        { key: 'bookings', icon: 'history', label: t('nav.bookings'), onPress: go('bookings') },
        { key: 'notifications', icon: 'bell', label: t('nav.notifications'), onPress: go('notifications'), badge: unread },
        { key: 'profile', icon: 'user', label: t('nav.profile'), onPress: go('profile') },
      ]}
    />
  );
}
