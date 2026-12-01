import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Language } from '@azadmove/shared';
import { Button, ContourField, Emblem, Flag, Icon, PressableScale, Text, radius, spacing, useLocale, useTheme } from '@azadmove/ui';
import { usePreferences } from './preferences';

const OPTIONS: { lang: Language; label: string; sample: string }[] = [
  { lang: 'en', label: 'English', sample: 'Where to?' },
  { lang: 'ur', label: 'اردو', sample: 'کہاں جانا ہے؟' },
];

/**
 * First screen of both apps. Each option is written in its own language and
 * the whole screen switches as soon as one is tapped.
 */
export function LanguageChooser({ onContinue }: { onContinue: () => void }) {
  const { deviceLanguage, language, update } = usePreferences();
  const { t, setLang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [choice, setChoice] = useState<Language>(language ?? deviceLanguage);

  const pick = (l: Language) => {
    setChoice(l);
    setLang(l);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <ContourField width={width} height={height} seed={9} />
      <View style={styles.body}>
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Emblem size={92} />
          <Text variant="display" align="center">
            {t('language.title')}
          </Text>
        </View>
        <View style={{ gap: spacing.md }}>
          {OPTIONS.map((o) => {
            const on = o.lang === choice;
            return (
              <PressableScale
                key={o.lang}
                haptic
                onPress={() => pick(o.lang)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={o.label}
                style={[styles.option, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }]}>
                <Flag lang={o.lang} width={36} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text variant="heading">{o.label}</Text>
                  <Text color="textMuted">{o.sample}</Text>
                </View>
                <View style={[styles.radio, { borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accent : 'transparent' }]}>
                  {on && <Icon name="check" size={16} tint={colors.textOnPrimary} strokeWidth={2.5} />}
                </View>
              </PressableScale>
            );
          })}
        </View>
      </View>
      <View style={styles.footer}>
        <Button
          label={t('common.continue')}
          fullWidth
          icon="forward"
          onPress={async () => {
            await update({ language: choice });
            onContinue();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  body: { paddingHorizontal: spacing.xl, gap: spacing.xl },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1.5 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: spacing.xl },
});
