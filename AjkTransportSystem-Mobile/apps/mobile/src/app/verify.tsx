import { useEffect, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, StatusPill, Text, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { OtpInput } from '@/components/Bits';
import { authService, ServiceError, type CodeProof, type Session } from '@/services';
import { getChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';

const RESEND_SEC = 60;

/**
 * One-time code screen, shared by sign-up and password reset. The server emails
 * the 6-digit code; a development server also shows it on screen.
 */
export default function VerifyScreen() {
  const { t } = useLocale();
  const { setSession } = useSession();
  const params = useLocalSearchParams<{ id: string; target: string; identifier?: string; purpose: 'signup' | 'reset'; preview?: string }>();
  const [verificationId, setVerificationId] = useState(params.id);
  const [previewCode, setPreviewCode] = useState(params.preview);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(RESEND_SEC);

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  const errorText = (e: unknown) => {
    const c = e instanceof ServiceError ? e.code : '';
    if (c === 'invalid_code') return t('auth.invalidCode');
    if (c === 'expired' || c === 'code_expired') return t('auth.codeExpired');
    if (c === 'too_many' || c === 'too_many_attempts') return t('auth.tooManyCodes');
    if (c === 'verification_unavailable') return t('auth.verificationUnavailable');
    if (c === 'email_taken') return t('auth.emailTaken');
    return t('states.errorBody');
  };

  const finish = async (s: Session | { resetToken: string }) => {
    if ('resetToken' in s) return router.replace({ pathname: '/reset', params: { token: s.resetToken } });
    await setSession(s);
    // every account starts as a passenger; a new driver goes on to add the vehicle
    router.replace((await getChosenMode()) === 'driver' ? '/drive/register' : '/home');
  };

  const complete = async (proof: CodeProof) => {
    setBusy(true);
    setError(undefined);
    try {
      await finish(params.purpose === 'signup' ? await authService.completeSignUp(verificationId, proof) : await authService.verifyReset(verificationId, proof));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (value = code) => {
    if (value.length !== 6 || busy) return;
    void complete({ code: value });
  };

  const resend = async () => {
    setError(undefined);
    try {
      // sign-up: the details are sent again from the previous screen
      if (params.purpose !== 'reset' || !params.identifier) return router.back();
      const v = await authService.startReset(params.identifier);
      setVerificationId(v.verificationId);
      setPreviewCode(v.previewCode);
      setCode('');
      setLeft(RESEND_SEC);
    } catch (e) {
      setError(errorText(e));
    }
  };

  // reached without a code request (a stale link): nothing to verify, go back to sign-in
  if (!params.id || !params.target) return <Redirect href="/sign-in" />;

  return (
    <Screen title={t('auth.verifyTitle')} footer={<Button label={t('auth.verify')} fullWidth loading={busy} disabled={code.length !== 6} onPress={() => submit()} />}>
      <Text color="textMuted">{t('auth.verifyBody', { target: params.target })}</Text>
      {previewCode ? <StatusPill tone="warning" icon="info" label={t('preview.devCode', { code: previewCode })} /> : null}
      <OtpInput
        value={code}
        error={!!error}
        onChange={(v) => {
          setCode(v);
          setError(undefined);
          if (v.length === 6) submit(v);
        }}
      />
      {error && (
        <Text color="danger" align="center" accessibilityRole="alert">
          {error}
        </Text>
      )}
      {left > 0 ? (
        <Text color="textMuted" align="center">
          {t('auth.resendIn', { sec: left })}
        </Text>
      ) : (
        <Button label={t('auth.resend')} variant="quiet" size="md" style={{ alignSelf: 'center' }} onPress={resend} />
      )}
    </Screen>
  );
}
