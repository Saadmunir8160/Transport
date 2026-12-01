import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Text, TextField, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { parseIdentifier } from '@/lib/identifier';
import { authService, ServiceError } from '@/services';

export default function ForgotScreen() {
  const { t } = useLocale();
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const id = parseIdentifier(identifier);
    if (!id) return setError(t('auth.identifierInvalid'));
    setBusy(true);
    try {
      const v = await authService.startReset(id.value);
      router.push({ pathname: '/verify', params: { id: v.verificationId, target: v.sentTo ?? id.value, identifier: id.value, purpose: 'reset', preview: v.previewCode ?? '' } });
    } catch (e) {
      const code = e instanceof ServiceError ? e.code : '';
      setError(
        code === 'account_not_found'
          ? t('auth.accountNotFound')
          : code === 'verification_unavailable'
            ? t('auth.verificationUnavailable')
            : code === 'too_many'
              ? t('auth.tooManyCodes')
              : t('states.errorBody')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('auth.forgotTitle')} footer={<Button label={t('auth.sendCode')} fullWidth loading={busy} onPress={submit} />}>
      <Text color="textMuted">{t('auth.forgotBody')}</Text>
      <TextField
        label={t('auth.emailOrPhone')}
        ltr
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="name@example.com / 03XX XXXXXXX"
        value={identifier}
        onChangeText={setIdentifier}
        error={error}
      />
    </Screen>
  );
}
