import { useState } from 'react';
import { router } from 'expo-router';
import { useLocale } from '@azadmove/ui';
import { useDuty } from '@/driver/state/duty';
import { setChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';

/**
 * Driver → passenger. Going offline comes first: the server refuses a booking
 * from an account that is online as a driver, and no offer may arrive while
 * the app is on the passenger side.
 */
export function useSwitchToPassenger() {
  const { t } = useLocale();
  const { switchMode } = useSession();
  const duty = useDuty();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      if (duty.online) await duty.setOnline(false);
      await setChosenMode('passenger');
      await switchMode('passenger');
      router.replace('/home');
    } catch {
      setError(t('mode.switchFailed'));
    } finally {
      setBusy(false);
    }
  };

  // on a trip the driver has to finish (or cancel) it first
  const blocked =
    !!duty.trip && duty.trip.status !== 'completed' && duty.trip.status !== 'cancelled';
  return { run, busy, error, blocked };
}
