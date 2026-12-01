import { useState } from 'react';
import { router } from 'expo-router';
import { Button, TextField, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { useSession } from '@/state/session';

export default function EditProfileScreen() {
  const { t } = useLocale();
  const { session, updateUser } = useSession();
  const [name, setName] = useState(session?.user.name ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (name.trim().length < 2) return setError(t('auth.nameRequired'));
    setBusy(true);
    await updateUser({ name: name.trim() }).finally(() => setBusy(false));
    router.back();
  };

  return (
    <Screen title={t('profile.edit')} footer={<Button label={t('common.save')} fullWidth loading={busy} onPress={save} />}>
      <TextField label={t('auth.name')} value={name} onChangeText={setName} error={error} autoComplete="name" />
      <TextField label={t('form.phone')} value={session?.user.phone ?? ''} editable={false} ltr />
    </Screen>
  );
}
