import { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Text, TextField, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { authService } from '@/services';

export default function ResetScreen() {
  const { t } = useLocale();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string; form?: string }>({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const next = {
      password: password.length >= 8 ? undefined : t('form.passwordError'),
      confirm: confirm === password ? undefined : t('auth.passwordsDontMatch'),
    };
    setErrors(next);
    if (next.password || next.confirm) return;
    setBusy(true);
    try {
      await authService.completeReset(token, password);
      setDone(true);
    } catch {
      // an expired reset or no connection: say so instead of leaving the button spinning
      setErrors({ form: t('states.errorBody') });
    } finally {
      setBusy(false);
    }
  };

  // only reachable from the code screen, which passes the reset token
  if (!token) return <Redirect href="/forgot" />;

  if (done) {
    return (
      <Screen title={t('auth.passwordChanged')} back={false} footer={<Button label={t('auth.signIn')} fullWidth onPress={() => router.replace('/sign-in')} />}>
        {null}
      </Screen>
    );
  }

  return (
    <Screen title={t('auth.resetTitle')} footer={<Button label={t('auth.savePassword')} fullWidth loading={busy} onPress={submit} />}>
      <TextField label={t('auth.newPassword')} icon="shield" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} error={errors.password} />
      <TextField label={t('auth.confirmPassword')} icon="shield" secureTextEntry value={confirm} onChangeText={setConfirm} error={errors.confirm} />
      {errors.form && (
        <Text color="danger" accessibilityRole="alert">
          {errors.form}
        </Text>
      )}
    </Screen>
  );
}
