import type { ComponentType } from 'react';
import { Redirect } from 'expo-router';
import { useSession } from '@/driver/session';

/**
 * Driver-only screens: shown only to a session signed in to driver mode with
 * an approved driver profile. Anyone else (a passenger session, an unapproved
 * driver, a deep link) goes back to the entry gate, which picks the right
 * screen. The server checks the same thing on every driver request; this only
 * keeps the app from opening a screen it can't use.
 */
export function driverOnly<P extends object>(Screen: ComponentType<P>) {
  function Guarded(props: P) {
    const session = useSession().session;
    if (!session) return <Redirect href="/" />;
    if (session.driver.verification !== 'approved') return <Redirect href="/drive/status" />;
    return <Screen {...props} />;
  }
  Guarded.displayName = `driverOnly(${Screen.displayName ?? Screen.name})`;
  return Guarded;
}
