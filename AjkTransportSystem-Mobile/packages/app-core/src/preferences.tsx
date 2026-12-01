import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getLocales } from 'expo-localization';
import type { Language } from '@azadmove/shared';
import type { ThemeMode } from '@azadmove/ui';
import { prefs } from './storage';

export interface Preferences {
  /** null until the user picks one on the first screen */
  language: Language | null;
  onboarded: boolean;
  /** Settings → Appearance; "system" follows the phone */
  theme: ThemeMode;
  /** the service city picked on "Where are you?" (a city id from the server); null until chosen */
  cityId: string | null;
}

interface PreferencesValue extends Preferences {
  loaded: boolean;
  /** device language, used to pre-select the choice on first launch */
  deviceLanguage: Language;
  update: (patch: Partial<Preferences>) => Promise<void>;
}

const Ctx = createContext<PreferencesValue | null>(null);
const EMPTY: Preferences = { language: null, onboarded: false, theme: 'system', cityId: null };

export function PreferencesProvider({ storageKey, children }: { storageKey: string; children: ReactNode }) {
  const [state, setState] = useState<Preferences>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const current = useRef(state);
  const deviceLanguage: Language = getLocales()[0]?.languageCode === 'ur' ? 'ur' : 'en';

  useEffect(() => {
    prefs.get<Partial<Preferences>>(storageKey, EMPTY).then((saved) => {
      // older saved preferences have no theme yet: fill in the defaults
      const p = { ...EMPTY, ...saved };
      current.current = p;
      setState(p);
      setLoaded(true);
    });
  }, [storageKey]);

  const update = useCallback(
    async (patch: Partial<Preferences>) => {
      const next = { ...current.current, ...patch };
      current.current = next;
      setState(next);
      await prefs.set(storageKey, next);
    },
    [storageKey]
  );

  const value = useMemo(() => ({ ...state, loaded, deviceLanguage, update }), [state, loaded, deviceLanguage, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePreferences() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePreferences outside PreferencesProvider');
  return v;
}
