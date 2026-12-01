import type { ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from '@azadmove/ui';
import { usePreferences } from './preferences';

/**
 * Applies the saved theme choice (Light / Dark / System) to everything below.
 *
 * No wrong-theme flash: the apps keep the native splash screen up until the
 * saved preferences are loaded (see each app's `Ready`), and this provider is
 * controlled by those preferences - so the first frame that is ever drawn
 * already uses the right theme. "System" follows the phone live.
 */
export function PreferredTheme({ children }: { children: ReactNode }) {
  const { theme, update } = usePreferences();
  return (
    <ThemeProvider mode={theme} onChange={(t) => void update({ theme: t })}>
      {children}
    </ThemeProvider>
  );
}

/** Status-bar icons that stay readable on the current theme. */
export function ThemedStatusBar() {
  const { name } = useTheme();
  return <StatusBar style={name === 'dark' ? 'light' : 'dark'} />;
}
