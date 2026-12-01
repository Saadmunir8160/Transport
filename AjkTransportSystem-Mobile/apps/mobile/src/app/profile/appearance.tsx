import { Text, useLocale } from '@azadmove/ui';
import { Screen, ThemeChooser } from '@azadmove/app-core';

/** Settings → Appearance: Light, Dark or the phone's setting. Saved on this phone. */
export default function AppearanceScreen() {
  const { t } = useLocale();
  return (
    <Screen title={t('appearance.title')}>
      <Text color="textMuted">{t('appearance.systemHint')}</Text>
      <ThemeChooser />
    </Screen>
  );
}
