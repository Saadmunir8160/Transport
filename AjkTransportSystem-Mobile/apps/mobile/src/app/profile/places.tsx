import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, IconButton, ListRow, StateView, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { useSavedPlaces } from '@/state/hooks';

export default function SavedPlacesScreen() {
  const { t } = useLocale();
  const saved = useSavedPlaces();

  return (
    <Screen
      title={t('profile.savedPlaces')}
      footer={<Button label={t('home.addPlace')} icon="plus" fullWidth onPress={() => router.push({ pathname: '/search', params: { field: 'save' } })} />}>
      {saved.list.length === 0 ? (
        <StateView icon="pin" title={t('profile.savedPlaces')} body={t('profile.noSavedPlaces')} />
      ) : (
        <View>
          {saved.list.map((p) => (
            <ListRow
              key={p.key}
              icon={p.key === 'home' ? 'home' : 'pin'}
              title={p.label}
              subtitle={p.sublabel}
              showChevron={false}
              trailing={<IconButton icon="close" size={36} accessibilityLabel={`${t('common.remove')} ${p.label}`} onPress={() => saved.remove(p.key)} />}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
