import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Backdrop, Button, Icon, Text, radius, readableColumn, spacing, useLocale, useTheme } from '@azadmove/ui';
import { usePreferences } from '@azadmove/app-core';

/**
 * Explains *before* the Android dialog why location is needed. Only
 * foreground ("while using the app") permission is ever requested here.
 */
export default function LocationScreen() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { update } = usePreferences();
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  // where the welcome screen's button was heading (Get started → sign up, Sign in → sign in)
  const { next, role } = useLocalSearchParams<{ next?: string; role?: string }>();
  // drivers share their location with the passenger while online; say so before Android asks
  const driver = role === 'driver';

  const finish = async () => {
    await update({ onboarded: true });
    router.replace(next === '/sign-up' ? '/sign-up' : next === '/sign-in' ? '/sign-in' : '/');
  };

  const allow = async () => {
    setBusy(true);
    const res = await Location.requestForegroundPermissionsAsync().catch(() => null);
    setBusy(false);
    if (res?.granted) return finish();
    setDenied(true);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <Backdrop height={520 + insets.top} />
      <View style={styles.body}>
        <View style={[styles.tile, { backgroundColor: colors.accentSoft }]}>
          <Icon name="locate" size={52} color="primary" strokeWidth={1.6} />
        </View>
        <Text variant="display">{t(driver ? 'driver.permTitle' : 'onboarding.locationTitle')}</Text>
        <Text color="textMuted" style={{ fontSize: 17 }}>
          {t(driver ? 'driver.permBody' : 'onboarding.locationBody')}
        </Text>
        {driver && (
          <Text variant="caption" color="textMuted">
            {t('driver.permBackground')}
          </Text>
        )}
        {denied && (
          <Text color="warning" accessibilityRole="alert">
            {t('onboarding.locationDenied')}
          </Text>
        )}
      </View>
      <View style={styles.footer}>
        {!denied && <Button label={t('onboarding.locationAllow')} fullWidth icon="locate" loading={busy} onPress={allow} />}
        <Button label={denied ? t('common.continue') : t('onboarding.locationLater')} fullWidth variant={denied ? 'primary' : 'quiet'} onPress={finish} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  body: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.lg },
  tile: { width: 104, height: 104, borderRadius: radius.lg + 8, alignItems: 'center', justifyContent: 'center' },
  footer: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.sm },
});
