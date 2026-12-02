import { useState } from 'react';
import { router } from 'expo-router';
import { pkMobile } from '@azadmove/shared';
import { Button, Text, TextField, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { isEmail } from '@/lib/identifier';
import { authService, ServiceError } from '@/services';

export default function SignUpScreen() {
  const { t } = useLocale();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const p = pkMobile.safeParse(phone);
    const next = {
      name: name.trim().length >= 2 ? undefined : t('auth.nameRequired'),
      email: isEmail(email) ? undefined : t('auth.emailInvalid'),
      phone: p.success ? undefined : t('form.phoneInvalid'),
      password: password.length >= 8 ? undefined : t('form.passwordError'),
      confirm: confirm === password ? undefined : t('auth.passwordsDontMatch'),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || !p.success) return;
    setBusy(true);
    try {
      const v = await authService.startSignUp({ name: name.trim(), email: email.trim().toLowerCase(), phone: p.data, password });
      router.push({
        pathname: '/verify',
        params: { id: v.verificationId, target: v.sentTo ?? email.trim(), purpose: 'signup', preview: v.previewCode ?? '' },
      });
    } catch (e) {
      const code = e instanceof ServiceError ? e.code : '';
      setErrors({
        form:
          code === 'phone_taken'
            ? t('auth.phoneTaken')
            : code === 'email_taken'
              ? t('auth.emailTaken')
              : code === 'verification_unavailable'
                ? t('auth.verificationUnavailable')
                : code === 'too_many'
                  ? t('auth.tooManyCodes')
                  : t('states.errorBody'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('auth.signUp')} footer={<Button label={t('common.continue')} fullWidth loading={busy} onPress={submit} />}>
      <TextField label={t('auth.name')} placeholder={t('auth.namePlaceholder')} autoComplete="name" value={name} onChangeText={setName} error={errors.name} />
      <TextField
        label={t('auth.email')}
        hint={t('auth.emailHint')}
        ltr
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        placeholder="name@example.com"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
      />
      <TextField
        label={t('form.phone')}
        hint={t('form.phoneHint')}
        prefix="+92"
        ltr
        keyboardType="phone-pad"
        placeholder="3XX XXXXXXX"
        value={phone}
        onChangeText={setPhone}
        error={errors.phone}
      />
      <TextField label={t('form.password')} icon="shield" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} error={errors.password} />
      <TextField label={t('auth.confirmPassword')} icon="shield" secureTextEntry value={confirm} onChangeText={setConfirm} error={errors.confirm} />
      {errors.form && (
        <Text color="danger" accessibilityRole="alert">
          {errors.form}
        </Text>
      )}
    </Screen>
  );
}
