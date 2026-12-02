import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontAssets, LocaleProvider, OfflineBanner, spacing, useLocale, useTheme } from '@azadmove/ui';
import { PreferencesProvider, PreferredTheme, ThemedStatusBar, usePreferences } from '@azadmove/app-core';
import { SessionProvider, useSession } from '@/state/session';
import { RideProvider } from '@/state/ride';
import { DraftProvider } from '@/state/draft';
import { InboxProvider } from '@/state/inbox';
import { useOffline } from '@/state/hooks';
import { KEYS } from '@/lib/storage';
// registers the driver's background location task at start-up (must happen before use)
import '@/driver/lib/backgroundLocation';
import { DutyProvider } from '@/driver/state/duty';
import { RegistrationProvider } from '@/driver/state/registration';

SplashScreen.preventAutoHideAsync();

function OfflineOverlay() {
  const offline = useOffline();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.offline, { top: insets.top + spacing.sm }]}>
      <OfflineBanner visible={offline} title={t('network.offline')} hint={t('network.offlineHint')} />
    </View>
  );
}

/** Language comes from saved preferences; the device language is the default. */
function Localised({ children }: { children: ReactNode }) {
  const { language, deviceLanguage, update } = usePreferences();
  return (
    <LocaleProvider lang={language ?? deviceLanguage} onChange={(l) => update({ language: l })}>
      {children}
    </LocaleProvider>
  );
}

function Ready({ children }: { children: ReactNode }) {
  const p = usePreferences();
  const s = useSession();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = p.loaded && s.loaded && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  return ready ? children : null;
}

/** Screens that work without an account: onboarding and the sign-in / sign-up / reset flow. */
const PUBLIC = new Set(['', 'language', 'intro', 'role', 'location', 'city', 'sign-in', 'sign-up', 'forgot', 'verify', 'reset']);

/**
 * Signed out (or signed out elsewhere), an account screen opened from a link or
 * left in the history goes back through the entry gate instead of showing an
 * empty profile or a "could not load" error.
 */
function useAccountGuard() {
  const segments = useSegments();
  const { session } = useSession();
  const open = PUBLIC.has(segments[0] ?? '');
  useEffect(() => {
    if (!session && !open) router.replace('/');
  }, [session, open]);
}

/** Screen background follows the theme, so no white edge flashes during a dark slide. */
function AppStack() {
  const { colors } = useTheme();
  useAccountGuard();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <ThemedStatusBar />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.background } }} />
      <OfflineOverlay />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <PreferencesProvider storageKey={KEYS.preferences}>
          <PreferredTheme>
            <SessionProvider>
              <Ready>
                <Localised>
                  <RideProvider>
                    <InboxProvider>
                      <DraftProvider>
                        <RegistrationProvider>
                          <DutyProvider>
                            <AppStack />
                          </DutyProvider>
                        </RegistrationProvider>
                      </DraftProvider>
                    </InboxProvider>
                  </RideProvider>
                </Localised>
              </Ready>
            </SessionProvider>
          </PreferredTheme>
        </PreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  offline: { position: 'absolute', start: spacing.lg, end: spacing.lg },
});
