import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import type { MessageKey } from '@azadmove/i18n';
import { Button, Emblem, HeroPhoto, Text, Wordmark, readableColumn, spacing, useLocale, useTheme } from '@azadmove/ui';

const FEATURES: MessageKey[] = ['brand.localRides', 'brand.realRoutes', 'brand.safe'];

/**
 * Welcome: a photograph of the Muzaffarabad valley, the
 * AZAD MOVE emblem and wordmark, and the two ways in.
 */
export default function WelcomeScreen() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const artH = Math.min(height * 0.46, 420);

  // first "Passenger or Driver?", then location, then sign up / sign in
  const go = (next: '/sign-up' | '/sign-in') => router.push({ pathname: '/role', params: { next } });

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <HeroPhoto width={width} height={artH + insets.top} />

      <View style={[styles.body, { marginTop: -spacing.xxxl - spacing.sm }]}>
        <Animated.View entering={FadeInDown.duration(420)} style={{ alignItems: 'center', gap: spacing.md }}>
          <Emblem size={96} />
          <Wordmark size={36} />
        </Animated.View>

        {/* One quiet line instead of a row of icon tiles: the valley above is the visual. */}
        <Text variant="caption" color="textMuted" align="center">
          {FEATURES.map((f) => t(f)).join('  ·  ')}
        </Text>
      </View>

      <Animated.View entering={FadeInDown.delay(220).duration(420)} style={[styles.footer, { paddingBottom: insets.bottom + spacing.xl }]}>
        <Button label={t('onboarding.getStarted')} icon="forward" fullWidth onPress={() => go('/sign-up')} />
        <Button label={t('brand.signIn')} variant="secondary" fullWidth onPress={() => go('/sign-in')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, paddingHorizontal: spacing.xl, gap: spacing.xl, alignItems: 'center' },
  footer: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.sm },
});
