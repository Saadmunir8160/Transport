import { Redirect } from 'expo-router';
import { usePreferences } from '@azadmove/app-core';
import { useSession } from '@/state/session';

/**
 * Entry gate: language → welcome → "Passenger or Driver?" → sign in →
 * (passengers) "Where are you?" → the home of the mode the account is signed in to. A driver whose documents are
 * not approved yet waits on the status screen.
 */
export default function Gate() {
  const { language, onboarded, cityId } = usePreferences();
  const { session } = useSession();

  if (!language) return <Redirect href="/language" />;
  if (!onboarded) return <Redirect href="/intro" />;
  if (!session) return <Redirect href="/sign-in" />;
  if (session.mode === 'driver') {
    if (!session.driver) return <Redirect href="/drive/register" />;
    return <Redirect href={session.driver.verification === 'approved' ? '/drive/home' : '/drive/status'} />;
  }
  // passengers choose their service city once ("Where are you?"); changeable from home and profile
  if (!cityId) return <Redirect href="/city" />;
  return <Redirect href="/home" />;
}
