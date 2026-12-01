import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { formatPKR } from '@azadmove/i18n';
import { Button, Card, ContourField, Icon, Text, radius, spacing, useLocale, useTheme } from '@azadmove/ui';
import { bookingId, DriverCard } from '@/components/Bits';
import { useRide } from '@/state/ride';

/**
 * "Ride booked successfully" - shown once, when a driver accepts. Everything
 * on it is the real ride: the reference, the driver and the estimated fare.
 */
export default function BookedScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { ride, restoring } = useRide();

  useEffect(() => {
    if (!ride && !restoring) router.replace('/home');
  }, [ride, restoring]);
  if (!ride) return null;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <ContourField width={width} height={height} seed={44} opacity={0.07} />
      <View style={styles.body} accessibilityLiveRegion="polite">
        <Animated.View entering={FadeIn.duration(320)} style={[styles.check, { backgroundColor: colors.accent }]}>
          <Icon name="check" size={36} tint={colors.textOnPrimary} strokeWidth={2.5} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(120).duration(380)} style={{ gap: spacing.xs, alignItems: 'center' }}>
          <Text variant="title" align="center" accessibilityRole="header">
            {t('booking.bookedTitle')}
          </Text>
          <Text color="textMuted" align="center">
            {t('booking.bookedBody')}
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(380)} style={{ alignSelf: 'stretch', gap: spacing.md }}>
          <Card style={{ alignItems: 'center', gap: spacing.xs }}>
            <Text variant="overline" color="textMuted">
              {t('booking.bookingId')}
            </Text>
            <Text variant="title" numeric style={{ letterSpacing: 1.5, writingDirection: 'ltr' }}>
              {bookingId(ride.id)}
            </Text>
            <Text variant="caption" color="textMuted">
              {/* offers mode: the fare agreed with this driver (locked); otherwise the estimate */}
              {ride.agreedFare !== undefined ? t('offer.agreed') : t('booking.estimatedFare')} · {formatPKR(ride.agreedFare ?? ride.estimatedFare.total, lang)} · {t(`pay.${ride.paymentMethod}`)}
            </Text>
          </Card>
          {ride.driver && <DriverCard driver={ride.driver} />}
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <Button label={t('booking.trackRide')} icon="navigate" fullWidth onPress={() => router.replace('/trip')} />
        <Button label={t('booking.backHome')} variant="secondary" fullWidth onPress={() => router.replace('/home')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingHorizontal: spacing.xl },
  check: { width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: spacing.xl, gap: spacing.sm },
});
