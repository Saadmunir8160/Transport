export { prefs, secure } from '@azadmove/app-core';

export const KEYS = {
  preferences: 'am.preferences',
  savedPlaces: 'am.savedPlaces',
  profileExtras: 'am.profileExtras',
  /** "passenger" or "driver", chosen on first open; the mode to sign in to */
  chosenMode: 'am.mode',
  /** user + access/refresh tokens, Android Keystore only */
  session: 'am.session',
} as const;
