import { useMemo } from 'react';
import { useSession as useAccount } from '@/state/session';
import type { DriverProfile, DriverSession } from './services';

/**
 * The driver side of the one AZAD MOVE account. `session` is set only while
 * the app is in driver mode and the account has a driver profile, so the
 * driver's state (online, offers, GPS) never runs in passenger mode.
 */
export function useSession(): {
  session: DriverSession | null;
  setProfile: (p: DriverProfile) => Promise<void>;
  signOut: () => Promise<void>;
} {
  const account = useAccount();
  const s = account.session;
  const driverSession = useMemo<DriverSession | null>(
    () =>
      s && s.mode === 'driver' && s.driver
        ? { driver: s.driver, token: s.token, refreshToken: s.refreshToken }
        : null,
    [s]
  );
  return { session: driverSession, setProfile: account.setDriverProfile, signOut: account.signOut };
}
