import { Card, Text, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';

export default function HelpScreen() {
  const { t } = useLocale();
  return (
    <Screen title={t('profile.help')}>
      <Card>
        <Text>{t('profile.helpBody')}</Text>
      </Card>
    </Screen>
  );
}
