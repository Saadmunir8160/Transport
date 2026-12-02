import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import {
  isRTL,
  translate,
  type Language,
  type MessageKey,
  type TranslateParams,
} from '@azadmove/i18n';
import { darkColors, lightColors, type ThemeColors } from './tokens';

// ---------------------------------------------------------------- theme

/** the theme actually drawn */
export type ThemeName = 'light' | 'dark';
/** what the user chose: a theme, or "follow the phone" */
export type ThemeMode = ThemeName | 'system';

interface ThemeValue {
  /** resolved theme: what is on screen now */
  name: ThemeName;
  /** the user's choice (Settings → Appearance) */
  mode: ThemeMode;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  /** @deprecated use setMode */
  setTheme: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeValue>({
  name: 'light',
  mode: 'light',
  colors: lightColors,
  setMode: () => {},
  setTheme: () => {},
});

export const resolveTheme = (mode: ThemeMode, system: string | null | undefined): ThemeName =>
  mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

/**
 * Light, Dark or System. With `mode` passed in (saved preferences) the
 * provider is controlled and reports changes through `onChange`; "system"
 * follows the phone's setting live, without a restart.
 */
export function ThemeProvider({
  initial = 'system',
  mode: controlled,
  onChange,
  children,
}: {
  initial?: ThemeMode;
  mode?: ThemeMode;
  onChange?: (mode: ThemeMode) => void;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const [inner, setInner] = useState<ThemeMode>(initial);
  const mode = controlled ?? inner;
  const name = resolveTheme(mode, system);

  const setMode = useCallback(
    (next: ThemeMode) => {
      if (controlled === undefined) setInner(next);
      onChange?.(next);
    },
    [controlled, onChange]
  );

  const value = useMemo<ThemeValue>(
    () => ({ name, mode, colors: name === 'dark' ? darkColors : lightColors, setMode, setTheme: setMode }),
    [name, mode, setMode]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

// ---------------------------------------------------------------- locale

interface LocaleValue {
  lang: Language;
  isRTL: boolean;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, params?: TranslateParams) => string;
}

const LocaleContext = createContext<LocaleValue>({
  lang: 'en',
  isRTL: false,
  setLang: () => {},
  t: (key, params) => translate('en', key, params),
});

/**
 * Holds the current language and mirrors the layout for Urdu.
 *
 * Instead of I18nManager.forceRTL (which only applies after an app restart on
 * Android) the whole tree is wrapped in a View with `direction: 'rtl'`. Yoga
 * then mirrors every flex row, margin/padding *Start/*End and position
 * start/end below it immediately, so switching language needs no reload.
 * Components must therefore use start/end, never left/right.
 */
export function LocaleProvider({
  initial = 'en',
  lang: controlled,
  onChange,
  children,
}: {
  initial?: Language;
  /** pass to control the language from outside (e.g. saved preferences) */
  lang?: Language;
  onChange?: (lang: Language) => void;
  children: ReactNode;
}) {
  const [inner, setInner] = useState<Language>(initial);
  const lang = controlled ?? inner;

  const setLang = useCallback(
    (next: Language) => {
      if (controlled === undefined) setInner(next);
      onChange?.(next);
    },
    [controlled, onChange]
  );

  const value = useMemo<LocaleValue>(
    () => ({
      lang,
      isRTL: isRTL(lang),
      setLang,
      t: (key, params) => translate(lang, key, params),
    }),
    [lang, setLang]
  );

  return (
    <LocaleContext.Provider value={value}>
      <View style={[styles.fill, { direction: value.isRTL ? 'rtl' : 'ltr' }]}>{children}</View>
    </LocaleContext.Provider>
  );
}

export const useLocale = () => useContext(LocaleContext);

const styles = StyleSheet.create({ fill: { flex: 1 } });
