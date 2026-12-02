import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, useLocale } from '@azadmove/ui';

export type DriverTab = 'home' | 'earnings' | 'profile';

const PATH: Record<DriverTab, '/drive/home' | '/drive/earnings' | '/drive/profile'> = {
  home: '/drive/home',
  earnings: '/drive/earnings',
  profile: '/drive/profile',
};

/** Bottom tabs of the driver app: Home (panel and map), Earnings, Profile. */
export function DriverNav({ active }: { active: DriverTab }) {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const go = (tab: DriverTab) => () => router.replace(PATH[tab]);
  return (
    <BottomNav
      active={active}
      bottomInset={insets.bottom}
      items={[
        { key: 'home', icon: 'home', label: t('nav.home'), onPress: go('home') },
        { key: 'earnings', icon: 'cash', label: t('nav.earnings'), onPress: go('earnings') },
        { key: 'profile', icon: 'user', label: t('nav.profile'), onPress: go('profile') },
      ]}
    />
  );
}
