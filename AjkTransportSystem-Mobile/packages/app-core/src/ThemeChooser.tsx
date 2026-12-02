import { StyleSheet, View } from 'react-native';
import type { MessageKey } from '@azadmove/i18n';
import { Icon, PressableScale, Text, darkColors, lightColors, radius, spacing, useLocale, useTheme, type ThemeColors, type ThemeMode } from '@azadmove/ui';

const OPTIONS: { mode: ThemeMode; title: MessageKey; hint: MessageKey }[] = [
  { mode: 'system', title: 'appearance.system', hint: 'appearance.systemHint' },
  { mode: 'light', title: 'appearance.light', hint: 'appearance.lightHint' },
  { mode: 'dark', title: 'appearance.dark', hint: 'appearance.darkHint' },
];

/** A tiny drawing of a screen in the given colours: map strip, a card and a button. */
function MiniScreen({ c, half }: { c: ThemeColors; half?: 'start' | 'end' }) {
  return (
    <View
      style={[
        styles.mini,
        { backgroundColor: c.background, borderColor: c.border },
        half === 'start' && { borderTopEndRadius: 0, borderBottomEndRadius: 0, borderEndWidth: 0, width: 28 },
        half === 'end' && { borderTopStartRadius: 0, borderBottomStartRadius: 0, borderStartWidth: 0, width: 28 },
      ]}>
      <View style={[styles.miniMap, { backgroundColor: c.mapLand }]}>
        <View style={[styles.miniRoute, { backgroundColor: c.accent }]} />
      </View>
      <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border }]} />
      <View style={[styles.miniBtn, { backgroundColor: c.primary }]} />
    </View>
  );
}

function Preview({ mode }: { mode: ThemeMode }) {
  if (mode === 'light') return <MiniScreen c={lightColors} />;
  if (mode === 'dark') return <MiniScreen c={darkColors} />;
  return (
    <View style={{ flexDirection: 'row' }}>
      <MiniScreen c={lightColors} half="start" />
      <MiniScreen c={darkColors} half="end" />
    </View>
  );
}

/**
 * Settings → Appearance. The choice is saved with the app's preferences and
 * applies to every screen immediately.
 */
export function ThemeChooser() {
  const { t } = useLocale();
  const { colors, mode, setMode } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
      {OPTIONS.map((o) => {
        const on = o.mode === mode;
        return (
          <PressableScale
            key={o.mode}
            haptic
            pressedScale={0.985}
            onPress={() => setMode(o.mode)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(o.title)}
            style={[styles.option, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }]}>
            <Preview mode={o.mode} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{t(o.title)}</Text>
              <Text variant="caption" color="textMuted">
                {t(o.hint)}
              </Text>
            </View>
            <View style={[styles.radio, { borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accent : 'transparent' }]}>
              {on && <Icon name="check" size={14} tint={colors.textOnPrimary} strokeWidth={2.6} />}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5 },
  mini: { width: 56, height: 64, borderRadius: 10, borderWidth: 1, padding: 5, gap: 4, overflow: 'hidden' },
  miniMap: { height: 22, borderRadius: 5, justifyContent: 'center', paddingHorizontal: 5 },
  miniRoute: { height: 3, borderRadius: 2, width: '70%' },
  miniCard: { height: 12, borderRadius: 4, borderWidth: 1 },
  miniBtn: { height: 8, borderRadius: 4 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
