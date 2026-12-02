import { useState } from 'react';
import { router } from 'expo-router';
import { pkMobile } from '@azadmove/shared';
import { Button, Text, TextField, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { useEmergencyContact, type EmergencyContact } from '@/state/hooks';

export default function EmergencyContactScreen() {
  const { t } = useLocale();
  const { contact, loaded, save } = useEmergencyContact();
  if (!loaded) return <Screen title={t('profile.emergency')}>{null}</Screen>;
  return <EmergencyForm initial={contact} save={save} />;
}

function EmergencyForm({ initial, save }: { initial: EmergencyContact | null; save: (c: EmergencyContact | null) => Promise<void> }) {
  const { t } = useLocale();
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const submit = async () => {
    const p = pkMobile.safeParse(phone);
    const next = { name: name.trim() ? undefined : t('auth.nameRequired'), phone: p.success ? undefined : t('form.phoneInvalid') };
    setErrors(next);
    if (next.name || !p.success) return;
    await save({ name: name.trim(), phone: p.data });
    router.back();
  };

  return (
    <Screen title={t('profile.emergency')} footer={<Button label={t('common.save')} fullWidth onPress={submit} />}>
      <Text color="textMuted">{t('profile.emergencyHint')}</Text>
      <TextField label={t('profile.emergencyName')} value={name} onChangeText={setName} error={errors.name} />
      <TextField label={t('profile.emergencyPhone')} prefix="+92" ltr keyboardType="phone-pad" value={phone} onChangeText={setPhone} error={errors.phone} />
      {initial && (
        <Button
          label={t('common.remove')}
          variant="quiet"
          onPress={async () => {
            await save(null);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
