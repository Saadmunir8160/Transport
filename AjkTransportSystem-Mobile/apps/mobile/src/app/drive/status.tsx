import { useCallback } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import {
  Button,
  ContourField,
  ContourLoader,
  Icon,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { driverService } from '@/driver/services';
import { useSession } from '@/driver/session';
import { useSwitchToPassenger } from '@/driver/useSwitchToPassenger';

/** Verification status. Unapproved drivers wait here and cannot go online. */
export default function StatusScreen() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { session, setProfile, signOut } = useSession();
  const toPassenger = useSwitchToPassenger();

  // re-check with the server when the screen is shown, and every 20 s while waiting
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      const check = () =>
        driverService
          .refreshProfile(session)
          .then((p) => {
            if (
              p.verification !== session.driver.verification ||
              p.rejectionReason !== session.driver.rejectionReason
            )
              return setProfile(p);
          })
          .catch(() => {});
      void check();
      const id = setInterval(check, 20_000);
      return () => clearInterval(id);
    }, [session, setProfile])
  );

  if (!session) return null;
  const status = session.driver.verification;
  const approved = status === 'approved';

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + spacing.xxxl,
          paddingBottom: insets.bottom + spacing.xl,
        },
      ]}
    >
      <ContourField width={width} height={height} seed={57} opacity={0.08} />
      <View style={styles.body} accessibilityLiveRegion="polite">
        {approved ? (
          <View style={[styles.tile, { backgroundColor: colors.accentSoft }]}>
            <Icon name="check" size={52} color="accent" strokeWidth={2.2} />
          </View>
        ) : status === 'pending' ? (
          <ContourLoader size={104} accessibilityLabel={t('driver.statusPending')} />
        ) : (
          <View style={[styles.tile, { backgroundColor: colors.dangerSoft }]}>
            <Icon name="alert" size={52} color="danger" />
          </View>
        )}
        <Text variant="display">
          {approved
            ? t('driver.approvedTitle')
            : status === 'pending'
              ? t('driver.pendingTitle')
              : t('driver.rejectedTitle')}
        </Text>
        <Text color="textMuted" style={{ fontSize: 17 }}>
          {approved ? t('driver.approvedBody') : t('driver.pendingBody')}
        </Text>
        {!approved && status !== 'pending' && session.driver.rejectionReason ? (
          <Text color="danger" style={{ fontSize: 17 }}>
            {t('driver.rejectionReason', { reason: session.driver.rejectionReason })}
          </Text>
        ) : null}
      </View>
      <View style={styles.footer}>
        {approved && (
          <Button
            label={t('common.continue')}
            icon="forward"
            fullWidth
            onPress={() => router.replace('/drive/home')}
          />
        )}
        {/* while the documents are checked, the same account can still ride */}
        <Button
          label={t('mode.switchToPassenger')}
          variant="secondary"
          fullWidth
          loading={toPassenger.busy}
          onPress={toPassenger.run}
        />
        {toPassenger.error && (
          <Text color="danger" align="center" accessibilityRole="alert">
            {toPassenger.error}
          </Text>
        )}
        <Button
          label={t('profile.signOut')}
          variant="quiet"
          fullWidth
          onPress={async () => {
            await signOut();
            router.replace('/sign-in');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  tile: {
    width: 104,
    height: 104,
    borderRadius: radius.lg + 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: spacing.xl, gap: spacing.sm },
});
