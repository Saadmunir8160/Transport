import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, LogoMark, Text, TextField, spacing, useLocale } from '@azadmove/ui';
import { Screen, ServerAddress } from '@azadmove/app-core';
import { client, SERVER_KEY } from '@/lib/api';
import { parseIdentifier } from '@/lib/identifier';
import { authService, ServiceError } from '@/services';
import { getChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';

export default function SignInScreen() {
  const { t } = useLocale();
  const { setSession } = useSession();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const id = parseIdentifier(identifier);
    // accounts made on the website may have shorter passwords: the server decides
    const next = {
      identifier: id ? undefined : t('auth.identifierInvalid'),
      password: password.length > 0 ? undefined : t('form.passwordError'),
    };
    setErrors(next);
    if (next.identifier || next.password || !id) return;
    setBusy(true);
    try {
      const mode = await getChosenMode();
      // an account without a driver profile signed in to driver mode goes on to add its vehicle (entry gate)
      await setSession(await authService.signIn(id.value, password, mode));
      router.replace('/');
    } catch (e) {
      const code = e instanceof ServiceError ? e.code : '';
      setErrors({
        form:
          code === 'wrong_credentials'
            ? t('auth.wrongCredentials')
            : code === 'blocked'
              ? t('auth.blocked')
              : e instanceof ServiceError && code === 'use_web'
                ? e.message
                : t('states.errorBody'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back={false}
      footer={
        <>
          <Button label={t('auth.signIn')} fullWidth loading={busy} onPress={submit} />
          <Button label={t('auth.noAccount')} variant="quiet" fullWidth onPress={() => router.push('/sign-up')} />
        </>
      }>
      <View style={styles.hero}>
        <LogoMark size={56} />
        <Text variant="display">{t('auth.welcomeTitle')}</Text>
      </View>
      <ServerAddress client={client} storageKey={SERVER_KEY} />
      <TextField
        label={t('auth.emailOrPhone')}
        ltr
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="username"
        placeholder="name@example.com / 03XX XXXXXXX"
        value={identifier}
        onChangeText={setIdentifier}
        error={errors.identifier}
      />
      <TextField
        label={t('form.password')}
        icon="shield"
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        onSubmitEditing={submit}
      />
      {errors.form && (
        <Text color="danger" accessibilityRole="alert">
          {errors.form}
        </Text>
      )}
      <Button label={t('auth.forgot')} variant="quiet" size="md" onPress={() => router.push('/forgot')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.lg, marginTop: spacing.xxl },
});
