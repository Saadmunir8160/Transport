import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { cnic as cnicSchema } from '@azadmove/shared';
import { Screen } from '@azadmove/app-core';
import { Avatar, Button, Card, Text, TextField, spacing, useLocale } from '@azadmove/ui';
import { useRegistration } from '@/driver/state/registration';
import { setChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';

/**
 * Step 1 of 3 of becoming a driver. The account (name, verified mobile,
 * password) already exists, so only the CNIC is asked here; the vehicle and
 * the document photos follow.
 */
export default function DriverIdentityStep() {
  const { t, lang } = useLocale();
  const { session } = useSession();
  const { draft, patch } = useRegistration();
  const [cnic, setCnic] = useState(draft.cnic);
  const [error, setError] = useState<string>();

  if (!session) return <Redirect href="/sign-in" />;
  // already a driver: straight to the verification status
  if (session.driver) return <Redirect href="/drive/status" />;

  const next = () => {
    const c = cnicSchema.safeParse(cnic);
    setError(c.success ? undefined : t('driver.cnicInvalid'));
    if (!c.success) return;
    patch({ cnic: c.data });
    router.push('/drive/register/vehicle');
  };

  const later = async () => {
    await setChosenMode('passenger');
    router.replace('/home');
  };

  return (
    <Screen
      title={t('driver.register')}
      footer={
        <>
          <Button label={t('common.next')} icon="forward" fullWidth onPress={next} />
          <Button label={t('mode.switchToPassenger')} variant="quiet" fullWidth onPress={later} />
        </>
      }
    >
      <Text color="textMuted">{t('driver.step', { n: 1, total: 3 })}</Text>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={session.user.name} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">{session.user.name}</Text>
            <Text
              color="textMuted"
              style={{ writingDirection: 'ltr', textAlign: lang === 'ur' ? 'right' : 'left' }}
            >
              {session.user.phone}
            </Text>
          </View>
        </View>
      </Card>
      <TextField
        label={t('driver.cnic')}
        hint={t('driver.cnicHint')}
        ltr
        keyboardType="number-pad"
        placeholder="XXXXX-XXXXXXX-X"
        value={cnic}
        onChangeText={setCnic}
        error={error}
      />
    </Screen>
  );
}
