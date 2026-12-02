import { Linking } from 'react-native';
import { Card, Text, spacing, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { cityPhotos } from '@/components/cityPhotos';

export default function HelpScreen() {
  const { t } = useLocale();
  return (
    <Screen title={t('profile.help')}>
      <Card>
        <Text>{t('profile.helpBody')}</Text>
      </Card>

      <Text variant="heading" style={{ marginTop: spacing.md }}>
        {t('profile.photoCredits')}
      </Text>
      <Card>
        {Object.values(cityPhotos).map((p) => (
          <Text
            key={p.title}
            variant="caption"
            color="textMuted"
            accessibilityRole={p.url ? 'link' : 'text'}
            onPress={p.url ? () => Linking.openURL(p.url) : undefined}
            style={{ paddingVertical: spacing.xs }}>
            {p.title}, {p.author}, {p.license}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}
