import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDistanceKm, formatMinutes, formatPKR } from '@azadmove/i18n';
import { useLocale, useTheme } from '../providers';
import { radius, spacing, textVariants, type TextVariant, type ThemeColors } from '../tokens';
import { Text } from '../components/Text';
import { Button, IconButton } from '../components/Button';
import { TextField } from '../components/TextField';
import { Card, ListRow, RidgeDivider, SectionHeader } from '../components/Surfaces';
import { Segmented, StatusPill } from '../components/Status';
import { OfflineBanner, StateView } from '../components/States';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../icons/Icon';
import { iconNames } from '../icons/paths';
import { Logo, LogoMark } from '../brand/Logo';
import { ContourLoader } from '../brand/ContourArt';
import { RiverRoute } from '../brand/RiverRoute';

type Category = 'bike' | 'rickshaw' | 'car' | 'car_ac';

const SWATCHES: (keyof ThemeColors)[] = [
  'background',
  'surface',
  'surfaceSunken',
  'primary',
  'accent',
  'accentSoft',
  'text',
  'textMuted',
  'border',
  'warning',
  'danger',
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      {children}
    </View>
  );
}

/**
 * Living style guide (Phase 2). Every component of the design system in both
 * languages and both themes, so changes can be reviewed on a real phone.
 */
export function DesignGuide({ onBack }: { onBack?: () => void }) {
  const { colors, name: theme, setTheme } = useTheme();
  const { t, lang, setLang } = useLocale();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<Category>('car');
  const [sheet, setSheet] = useState(false);
  const [offline, setOffline] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('abc');

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xxxl }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.topBar}>
          {onBack && <IconButton icon="back" accessibilityLabel={t('common.back')} onPress={onBack} />}
          <Logo size={36} />
        </View>
        <Text variant="display">{t('designGuide.title')}</Text>
        <Text color="textMuted">{t('designGuide.subtitle')}</Text>

        <Segmented
          options={[
            { value: 'en', label: t('language.english') },
            { value: 'ur', label: t('language.urdu') },
          ]}
          value={lang}
          onChange={setLang}
        />
        <Segmented
          options={[
            { value: 'light', label: t('designGuide.dayMode') },
            { value: 'dark', label: t('designGuide.theme') },
          ]}
          value={theme}
          onChange={setTheme}
        />

        <OfflineBanner visible={offline} title={t('network.offline')} hint={t('network.offlineHint')} />

        <Section title={t('designGuide.colours')}>
          <View style={styles.swatches}>
            {SWATCHES.map((key) => (
              <View key={key} style={styles.swatch}>
                <View style={[styles.swatchChip, { backgroundColor: colors[key], borderColor: colors.border }]} />
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {key}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title={t('designGuide.type')}>
          {(Object.keys(textVariants) as TextVariant[]).map((v) => (
            <View key={v}>
              <Text variant="caption" color="textMuted">
                {`${v} · ${textVariants[v].size}`}
              </Text>
              <Text variant={v} numberOfLines={2}>
                {v === 'overline' ? t('ride.estimatedFare') : t('ride.whereTo')}
              </Text>
            </View>
          ))}
          <Text variant="title" numeric>
            {formatPKR(1250, lang)} · {formatDistanceKm(14.6, lang)} · {formatMinutes(95, lang)}
          </Text>
        </Section>

        <Section title={t('designGuide.buttons')}>
          <Button label={t('common.confirm')} fullWidth icon="check" onPress={() => {}} />
          <View style={styles.wrapRow}>
            <Button label={t('common.continue')} variant="secondary" size="md" icon="forward" onPress={() => {}} />
            <Button label={t('common.cancel')} variant="quiet" size="md" onPress={() => {}} />
            <Button label="SOS" variant="danger" size="md" icon="shield" onPress={() => {}} />
          </View>
          <View style={styles.wrapRow}>
            <Button label={t('common.loading')} size="md" loading />
            <Button label={t('common.continue')} size="md" disabled />
          </View>
          <View style={styles.wrapRow}>
            <IconButton icon="locate" accessibilityLabel="Locate" />
            <IconButton icon="phone" tone="primary" accessibilityLabel="Call" />
            <IconButton icon="shield" tone="danger" accessibilityLabel="SOS" />
            <IconButton icon="back" accessibilityLabel={t('common.back')} />
          </View>
        </Section>

        <Section title={t('designGuide.fields')}>
          <TextField
            label={t('form.phone')}
            hint={t('form.phoneHint')}
            prefix="+92"
            ltr
            keyboardType="phone-pad"
            placeholder="3XX XXXXXXX"
            value={phone}
            onChangeText={setPhone}
          />
          <TextField
            label={t('form.password')}
            icon="shield"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            error={password.length < 8 ? t('form.passwordError') : undefined}
          />
          <TextField label={t('ride.dropoff')} icon="search" placeholder={t('ride.whereTo')} />
        </Section>

        <Section title={t('designGuide.cards')}>
          <Card>
            <View style={styles.cardTop}>
              <StatusPill label={t('ride.driverLive')} tone="live" />
              <Text variant="heading" numeric>
                {formatPKR(380, lang)}
              </Text>
            </View>
            <RiverRoute from={t('designGuide.sampleFrom')} to={t('designGuide.sampleTo')} />
            <Text variant="caption" color="textMuted">
              {t('designGuide.sampleBody')}
            </Text>
          </Card>
          <Card tone="sunken">
            <ListRow icon="history" title={t('designGuide.sampleTitle')} subtitle={t('designGuide.sampleBody')} onPress={() => {}} />
            <ListRow icon="globe" title={t('language.title')} trailing={<Text color="textMuted">{t('language.urdu')}</Text>} onPress={() => {}} />
            <ListRow icon="phone" title={t('form.phone')} subtitle="+92 3XX XXXXXXX" onPress={() => {}} />
          </Card>
        </Section>

        <Section title={t('designGuide.status')}>
          <View style={styles.wrapRow}>
            <StatusPill label={t('ride.driverLive')} tone="live" />
            <StatusPill label={t('ride.driverLastSeen', { sec: 35 })} tone="warning" icon="clock" />
            <StatusPill label={t('ride.findingDriver')} tone="neutral" icon="search" />
            <StatusPill label={t('common.cancel')} tone="danger" icon="close" />
          </View>
          <Segmented
            options={[
              { value: 'bike', label: t('ride.categories.bike'), icon: 'bike' },
              { value: 'rickshaw', label: t('ride.categories.rickshaw'), icon: 'rickshaw' },
              { value: 'car', label: t('ride.categories.car'), icon: 'car' },
            ]}
            value={category === 'car_ac' ? 'car' : category}
            onChange={setCategory}
          />
        </Section>

        <Section title={t('designGuide.icons')}>
          <View style={styles.icons}>
            {iconNames.map((n) => (
              <View key={n} style={[styles.iconCell, { borderColor: colors.border }]}>
                <Icon name={n} size={24} />
                <Text variant="caption" color="textMuted" numberOfLines={1} style={styles.iconLabel}>
                  {n}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title={t('designGuide.motifs')}>
          <View style={[styles.wrapRow, { alignItems: 'center' }]}>
            <LogoMark size={56} />
            <LogoMark size={56} inverted />
            <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
          </View>
          <RidgeDivider width={160} />
        </Section>

        <Section title={t('designGuide.states')}>
          <Card style={{ padding: 0 }}>
            <StateView title={t('states.emptyTitle')} body={t('states.emptyBody')} />
          </Card>
          <Card style={{ padding: 0 }}>
            <StateView
              kind="error"
              title={t('states.errorTitle')}
              body={t('states.errorBody')}
              actionLabel={t('common.retry')}
              onAction={() => {}}
            />
          </Card>
          <Button
            label={offline ? t('network.reconnecting') : t('network.offline')}
            variant="secondary"
            size="md"
            icon="wifiOff"
            onPress={() => setOffline((o) => !o)}
          />
        </Section>

        <Section title={t('designGuide.sheet')}>
          <Button label={t('designGuide.openSheet')} variant="secondary" icon="plus" onPress={() => setSheet(true)} />
        </Section>
      </ScrollView>

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} accessibilityLabel={t('designGuide.sheet')}>
        <Text variant="title">{t('ride.whereTo')}</Text>
        <Text color="textMuted">{t('designGuide.sheetBody')}</Text>
        <ListRow icon="pickup" title={t('ride.pickup')} subtitle={t('designGuide.sampleFrom')} />
        <ListRow icon="dropoff" title={t('ride.dropoff')} subtitle={t('designGuide.sampleTo')} />
        <Button label={t('common.confirm')} fullWidth onPress={() => setSheet(false)} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  section: { gap: spacing.md },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: { width: 72, gap: spacing.xs },
  swatchChip: { height: 44, borderRadius: radius.md, borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconCell: {
    width: 76,
    height: 72,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  iconLabel: { maxWidth: 68 },
});
