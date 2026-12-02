import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Avatar, BottomSheet, Button, Card, ListRow, SectionHeader, Text, spacing, useLocale, useTheme } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { MainNav } from '@/components/MainNav';
import { setChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';
import { cityName } from '@/services/cities';
import { useCities } from '@/state/city';
import { useFeatures } from '@/state/hooks';

export default function ProfileScreen() {
  const { t, lang } = useLocale();
  const { mode } = useTheme();
  const { session, signOut, switchMode } = useSession();
  const [confirm, setConfirm] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<string>();
  const user = session?.user;
  const canDrive = !!session?.modes.includes('driver');
  const { city } = useCities();
  const features = useFeatures();

  const toDriver = async () => {
    setSwitching(true);
    setSwitchError(undefined);
    try {
      await setChosenMode('driver');
      await switchMode('driver');
      router.replace('/');
    } catch {
      setSwitchError(t('mode.switchFailed'));
    } finally {
      setSwitching(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={t('profile.title')} back={false} nav={<MainNav active="profile" />}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={user?.name ?? ''} size={60} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading">{user?.name}</Text>
              <Text color="textMuted" style={{ writingDirection: 'ltr', textAlign: lang === 'ur' ? 'right' : 'left' }}>
                {user?.phone}
              </Text>
            </View>
          </View>
        </Card>

        <View>
          {canDrive ? (
            <ListRow icon="car" title={t('mode.switchToDriver')} subtitle={switchError} onPress={switching ? undefined : toDriver} />
          ) : (
            <ListRow icon="car" title={t('driver.register')} subtitle={t('mode.becomeDriverHint')} onPress={() => router.push('/drive/register')} />
          )}
        </View>

        <SectionHeader title={t('profile.title')} />
        <View>
          <ListRow icon="user" title={t('profile.edit')} onPress={() => router.push('/profile/edit')} />
          <ListRow icon="ridge" title={t('city.change')} subtitle={city ? cityName(city, lang) : undefined} onPress={() => router.push({ pathname: '/city', params: { change: '1' } })} />
          <ListRow icon="pin" title={t('profile.savedPlaces')} onPress={() => router.push('/profile/places')} />
          {features.intercity && <ListRow icon="ticket" title={t('intercity.tickets')} onPress={() => router.push('/intercity/tickets')} />}
          <ListRow icon="shield" title={t('profile.emergency')} subtitle={t('profile.emergencyHint')} onPress={() => router.push('/profile/emergency')} />
        </View>

        <SectionHeader title={t('appearance.title')} />
        <View>
          <ListRow icon="sliders" title={t('appearance.title')} subtitle={t(`appearance.${mode}`)} onPress={() => router.push('/profile/appearance')} />
          <ListRow icon="globe" title={t('profile.language')} subtitle={lang === 'ur' ? 'اردو' : 'English'} onPress={() => router.push('/profile/language')} />
          <ListRow icon="help" title={t('profile.help')} onPress={() => router.push('/profile/help')} />
          {__DEV__ && <ListRow icon="sliders" title={t('profile.designSystem')} onPress={() => router.push('/design')} />}
        </View>

        <Button label={t('profile.signOut')} variant="secondary" icon="logout" fullWidth onPress={() => setConfirm(true)} />
        <Text variant="caption" color="textMuted" align="center">
          {t('profile.version', { v: Constants.expoConfig?.version ?? '' })}
        </Text>
      </Screen>

      <BottomSheet visible={confirm} onClose={() => setConfirm(false)}>
        <Text variant="heading">{t('profile.signOutConfirm')}</Text>
        <Button
          label={t('profile.signOut')}
          variant="danger"
          fullWidth
          onPress={async () => {
            setConfirm(false);
            await signOut();
            router.replace('/sign-in');
          }}
        />
        <Button label={t('common.cancel')} variant="quiet" fullWidth onPress={() => setConfirm(false)} />
      </BottomSheet>
    </View>
  );
}
