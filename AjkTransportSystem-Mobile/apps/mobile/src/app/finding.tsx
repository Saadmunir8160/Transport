import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  Button,
  Backdrop,
  ContourLoader,
  StateView,
  Text,
  readableColumn, spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { useRide } from '@/state/ride';
import { OffersList } from '@/components/OffersList';

/** Shown while the matching algorithm offers the ride to drivers one by one. */
export default function FindingScreen() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { ride, restoring, cancel, clear, setAccepted } = useRide();
  // set when this screen itself navigates away, so clearing the ride does not also send it home
  const leaving = useRef(false);

  const leave = (to: '/quote' | '/home') => {
    leaving.current = true;
    clear();
    router.replace(to);
  };

  useEffect(() => {
    if (restoring || leaving.current) return;
    if (!ride) router.replace('/home');
    // a driver just accepted: show the confirmation once, then the live trip
    else if (ride.status === 'accepted') router.replace('/booked');
    else if (ride.status === 'arrived' || ride.status === 'in_progress') router.replace('/trip');
    else if (ride.status === 'cancelled') {
      clear();
      router.replace('/home');
    }
  }, [ride, restoring, clear]);

  if (ride?.status === 'no_driver') {
    return (
      <View
        style={[
          styles.fill,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
      >
        <Backdrop height={520 + insets.top} />
        <View style={styles.center}>
          <StateView
            kind="error"
            icon="search"
            title={t('finding.noDriverTitle')}
            body={t('finding.noDriverBody')}
            actionLabel={t('common.retry')}
            onAction={() => leave('/quote')}
          />
        </View>
        {/* a way out besides retrying: back to the map to change the trip or book later */}
        <View style={styles.footer}>
          <Button
            label={t('common.back')}
            variant="secondary"
            fullWidth
            onPress={() => leave('/home')}
          />
        </View>
      </View>
    );
  }

  // offers mode: the live offers from drivers, the passenger chooses one
  if (ride?.bookingMode === 'offers' && ride.status === 'searching') {
    return (
      <View
        style={[
          styles.fill,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
            paddingHorizontal: spacing.xl,
          },
        ]}
      >
        <Backdrop height={520 + insets.top} />
        <Text variant="title" style={{ marginBottom: spacing.md }}>
          {t('offer.waiting')}
        </Text>
        <OffersList
          ride={ride}
          onRide={setAccepted}
          onCancel={() => void cancel('passenger_cancelled_search')}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + spacing.xl,
        },
      ]}
    >
      <Backdrop height={520 + insets.top} />
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ContourLoader size={140} accessibilityLabel={t('finding.title')} />
        <Text variant="title" align="center">
          {t('finding.title')}
        </Text>
        <Text color="textMuted" align="center" style={{ maxWidth: 300 }}>
          {t('finding.body')}
        </Text>
      </View>
      <View style={styles.footer}>
        <Button
          label={t('finding.cancel')}
          variant="secondary"
          fullWidth
          onPress={() => cancel('passenger_cancelled_search')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  footer: { ...readableColumn, paddingHorizontal: spacing.xl },
});
