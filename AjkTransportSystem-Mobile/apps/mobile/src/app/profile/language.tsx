import type { Language } from '@azadmove/shared';
import { Segmented, Text, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { useSession } from '@/state/session';

/** Switching applies instantly (no restart) and is saved on the phone and the profile. */
export default function LanguageSettingScreen() {
  const { t, lang, setLang } = useLocale();
  const { updateUser } = useSession();

  const change = (l: Language) => {
    setLang(l);
    updateUser({ language: l }).catch(() => {});
  };

  return (
    <Screen title={t('profile.language')}>
      <Segmented
        options={[
          { value: 'en', label: t('language.english') },
          { value: 'ur', label: t('language.urdu') },
        ]}
        value={lang}
        onChange={change}
      />
      <Text color="textMuted">{t('ride.whereTo')}</Text>
    </Screen>
  );
}
