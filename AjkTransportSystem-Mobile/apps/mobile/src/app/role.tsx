import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { Backdrop, Button, Icon, PressableScale, Text, radius, readableColumn, spacing, useLocale, useTheme, type IconName } from '@azadmove/ui';
import type { Mode } from '@/services';
import { setChosenMode } from '@/state/mode';

const CHOICES: { mode: Mode; icon: IconName }[] = [
  { mode: 'passenger', icon: 'user' },
  { mode: 'driver', icon: 'car' },
];

/**
 * "Passenger or Driver?" on first open (like inDrive). One account does both;
 * this only decides which side the app opens on. It can be changed later in
 * the profile.
 */
export default function RoleScreen() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<Mode>('passenger');

  const go = async () => {
    await setChosenMode(mode);
    router.push({ pathname: '/location', params: { next: next ?? '/sign-up', role: mode } });
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <Backdrop height={520 + insets.top} />
      <Animated.View entering={FadeInDown.duration(320)} style={styles.body}>
        <Text variant="display">{t('mode.chooseTitle')}</Text>
        <Text color="textMuted" style={{ fontSize: 17 }}>
          {t('mode.chooseBody')}
        </Text>
        <View style={{ gap: spacing.md, marginTop: spacing.md }} accessibilityRole="radiogroup">
          {CHOICES.map((c) => {
            const on = c.mode === mode;
            return (
              <PressableScale
                key={c.mode}
                haptic
                onPress={() => setMode(c.mode)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(`mode.${c.mode}`)}
                style={[styles.choice, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }]}>
                <View style={[styles.icon, { backgroundColor: on ? colors.background : colors.surfaceSunken }]}>
                  <Icon name={c.icon} size={28} color={on ? 'accent' : 'text'} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="heading">{t(`mode.${c.mode}`)}</Text>
                  <Text color="textMuted">{t(c.mode === 'passenger' ? 'mode.passengerBody' : 'mode.driverBody')}</Text>
                </View>
                {on && <Icon name="check" size={22} color="accent" />}
              </PressableScale>
            );
          })}
        </View>
      </Animated.View>
      <View style={styles.footer}>
        <Button
          label={t(mode === 'driver' ? 'mode.continueAsDriver' : 'mode.continueAsPassenger')}
          icon="forward"
          fullWidth
          onPress={go}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  body: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.lg },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1.5 },
  icon: { width: 56, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  footer: { ...readableColumn, paddingHorizontal: spacing.xl, gap: spacing.sm },
});
