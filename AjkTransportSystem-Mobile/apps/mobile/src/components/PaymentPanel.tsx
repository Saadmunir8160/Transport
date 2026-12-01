import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { formatPKR } from '@azadmove/i18n';
import { Button, StatusPill, Text, spacing, useLocale, type StatusTone } from '@azadmove/ui';
import {
  rideService,
  ServiceError,
  type PaymentMethod,
  type PaymentStatus,
  type RidePayment,
} from '@/services';

const TONE: Record<PaymentStatus, StatusTone> = {
  pending: 'warning',
  paid: 'success',
  failed: 'danger',
  refunded: 'neutral',
  cancelled: 'neutral',
};

/**
 * After the ride: how it is paid and the payment's status, which only ever
 * comes from the server (the driver confirming cash, or the gateway
 * confirming a digital payment to the server). For a digital method the
 * passenger opens the gateway's own page; nothing on the phone can mark the
 * payment as paid.
 */
export function PaymentPanel({
  payment,
  method,
  amount,
}: {
  payment?: RidePayment;
  method: PaymentMethod;
  amount: number;
}) {
  const { t, lang } = useLocale();
  const [current, setCurrent] = useState<RidePayment | undefined>(payment);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // the newest known state: a settled status pushed by the server wins over a pending one read earlier
  const p = !current
    ? payment
    : !payment
      ? current
      : payment.status !== 'pending' && current.status === 'pending'
        ? payment
        : current;
  const m = p?.method ?? method;
  const status = p?.status ?? 'pending';

  // while the gateway page is open: ask the server for the status every few seconds (the server asks the gateway)
  useEffect(() => {
    if (!checking || !p) return;
    let alive = true;
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started > 3 * 60_000) {
        clearInterval(id);
        if (alive) setChecking(false);
        return;
      }
      rideService
        .payment(p.id)
        .then((x) => {
          if (!alive) return;
          setCurrent(x);
          if (x.status !== 'pending') setChecking(false);
        })
        .catch(() => {});
    }, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [checking, p]);

  const payNow = async () => {
    if (!p) return;
    setBusy(true);
    setMessage(null);
    try {
      const { url } = await rideService.checkout(p.id);
      await Linking.openURL(url);
      setChecking(true);
    } catch (e) {
      setMessage(
        e instanceof ServiceError && e.code === 'gateway_not_configured'
          ? t('pay.unavailable')
          : t('states.errorBody')
      );
    } finally {
      setBusy(false);
    }
  };

  const payInCash = async () => {
    if (!p) return;
    setBusy(true);
    try {
      setCurrent(await rideService.payCash(p.id));
    } catch {
      setMessage(t('states.errorBody'));
    } finally {
      setBusy(false);
    }
  };

  const digital = m === 'jazzcash' || m === 'easypaisa';
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
      >
        <Text color="textMuted">{t('pay.title')}:</Text>
        <Text variant="bodyStrong">{t(`pay.${m}`)}</Text>
        <StatusPill tone={TONE[status]} label={t(`pay.status_${status}`)} />
      </View>
      {m === 'cash' && status === 'pending' && (
        <StatusPill tone="success" icon="cash" label={t('complete.payCash')} />
      )}
      {digital && (status === 'pending' || status === 'failed') && (
        <>
          {checking ? (
            <Text color="textMuted" accessibilityLiveRegion="polite">
              {t('pay.checking', { method: t(`pay.${m}`) })}
            </Text>
          ) : (
            <Button
              label={t('pay.payNow', {
                amount: formatPKR(p?.amount ?? amount, lang),
                method: t(`pay.${m}`),
              })}
              fullWidth
              loading={busy}
              onPress={() => void payNow()}
            />
          )}
          <Button
            label={t('pay.useCash')}
            variant="quiet"
            fullWidth
            disabled={busy}
            onPress={() => void payInCash()}
          />
        </>
      )}
      {message && (
        <Text color="warning" accessibilityRole="alert">
          {message}
        </Text>
      )}
    </View>
  );
}
