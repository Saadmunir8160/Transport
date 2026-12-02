import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ContourLoader,
  Icon,
  IconButton,
  HeroPhoto,
  Logo,
  PressableScale,
  StateView,
  Text,
  TextField,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { usePreferences } from '@azadmove/app-core';
import { CityArt } from '@/components/CityArt';
import { cityName, cityService, type City, type ResolvedPosition } from '@/services/cities';
import { useSession } from '@/state/session';

type Detect =
  | { state: 'idle' }
  | { state: 'busy' }
  | { state: 'found'; r: ResolvedPosition & { city: City } }
  | { state: 'none'; message: string };

const COLUMNS = 3;

/**
 * "Where are you?" - the passenger's service city. The phone's position is
 * only used when the user taps "Detect my location", and the city found is
 * shown for confirmation: it is never picked silently. Cities and their
 * switches come from the server (admins add and enable them); each tile
 * shows the city's photograph when we have a licensed one, else a drawing.
 */
export default function CityScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const prefs = usePreferences();
  const { session } = useSession();
  const { change } = useLocalSearchParams<{ change?: string }>();
  const [cities, setCities] = useState<City[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [q, setQ] = useState('');
  const [detect, setDetect] = useState<Detect>({ state: 'idle' });
  const [saving, setSaving] = useState<string | null>(null);

  const fetchCities = useCallback(
    () => cityService.list().then(setCities, () => setLoadError(true)),
    []
  );
  useEffect(() => void fetchCities(), [fetchCities]);
  const load = () => {
    setLoadError(false);
    void fetchCities();
  };

  const choose = async (c: City) => {
    if (!c.enabled) return;
    setSaving(c.id);
    // the account keeps it too (for the admin and other phones); the phone's copy is what the app uses
    if (session) await cityService.setMine(c.id).catch(() => {});
    await prefs.update({ cityId: c.id });
    setSaving(null);
    if (change && router.canGoBack()) router.back();
    else router.replace('/');
  };

  const detectCity = async () => {
    setDetect({ state: 'busy' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted)
        return setDetect({ state: 'none', message: t('onboarding.locationDenied') });
      const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const r = await cityService.resolve(
        { lat: fix.coords.latitude, lng: fix.coords.longitude },
        lang
      );
      if (!r.city) return setDetect({ state: 'none', message: t('city.outside') });
      setDetect({ state: 'found', r: r as ResolvedPosition & { city: City } });
    } catch {
      setDetect({ state: 'none', message: t('city.detectFailed') });
    }
  };

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!cities) return [];
    return term
      ? cities.filter(
          (c) =>
            c.name.en.toLowerCase().includes(term) ||
            c.name.ur.includes(q.trim()) ||
            c.region.toLowerCase().includes(term)
        )
      : cities;
  }, [cities, q]);

  const gap = spacing.sm;
  const tileW = Math.floor((width - spacing.xl * 2 - gap * (COLUMNS - 1)) / COLUMNS);
  const heroH = 200 + insets.top;

  const header = (
    <View style={{ gap: spacing.lg, marginBottom: spacing.sm }}>
      {/* the valley illustration with the logo, full width */}
      <View style={{ marginHorizontal: -spacing.xl, height: heroH }}>
        <HeroPhoto width={width} height={heroH} fadeTo={colors.background} />
        <View style={[styles.heroLogo, { top: insets.top + spacing.lg }]}>
          <Logo size={36} />
        </View>
        {change && (
          <View style={[styles.heroBack, { top: insets.top + spacing.sm }]}>
            <IconButton
              icon="back"
              accessibilityLabel={t('common.back')}
              onPress={() => router.back()}
            />
          </View>
        )}
      </View>

      <View style={{ gap: spacing.xs }}>
        <View style={styles.row}>
          <Icon name="pin" size={26} color="primary" />
          <Text variant="display">{t('city.title')}</Text>
        </View>
        <Text color="textMuted">{t('city.body')}</Text>
      </View>

      {detect.state === 'found' ? (
        <Card tone="accent">
          <View style={styles.row}>
            <CityArt kind={detect.r.city.artwork} city={detect.r.city.id} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">
                {detect.r.area
                  ? t('city.youAreInArea', {
                      city: cityName(detect.r.city, lang),
                      area: detect.r.area,
                    })
                  : t('city.youAreIn', { city: cityName(detect.r.city, lang) })}
              </Text>
              {!detect.r.city.enabled && (
                <Text variant="caption" color="warning">
                  {t('city.notInService', { city: cityName(detect.r.city, lang) })}
                </Text>
              )}
            </View>
          </View>
          <View style={[styles.row, { marginTop: spacing.md }]}>
            <Button
              label={t('city.confirm')}
              size="md"
              disabled={!detect.r.city.enabled}
              loading={saving === detect.r.city.id}
              onPress={() => void choose(detect.r.city)}
            />
            <Button
              label={t('city.pickOther')}
              size="md"
              variant="quiet"
              onPress={() => setDetect({ state: 'idle' })}
            />
          </View>
        </Card>
      ) : (
        <Button
          label={detect.state === 'busy' ? t('city.detecting') : t('city.detect')}
          icon="navigate"
          fullWidth
          loading={detect.state === 'busy'}
          onPress={() => void detectCity()}
        />
      )}
      {detect.state === 'none' && (
        <Text color="warning" accessibilityRole="alert">
          {detect.message}
        </Text>
      )}

      <View
        style={styles.or}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.orLine, { backgroundColor: colors.border }]} />
        <Text variant="caption" color="textMuted">
          {t('city.or')}
        </Text>
        <View style={[styles.orLine, { backgroundColor: colors.border }]} />
      </View>

      <TextField
        label={t('city.search')}
        icon="search"
        value={q}
        onChangeText={setQ}
        autoCorrect={false}
      />
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {loadError ? (
        <View style={{ paddingTop: insets.top + spacing.xxl, paddingHorizontal: spacing.xl }}>
          <StateView
            kind="error"
            title={t('city.loadFailed')}
            body={t('states.errorBody')}
            actionLabel={t('common.retry')}
            onAction={load}
          />
        </View>
      ) : !cities ? (
        <View style={{ alignItems: 'center', paddingTop: insets.top + spacing.xxxl }}>
          <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(c) => c.id}
          numColumns={COLUMNS}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={<StateView title={t('city.noMatch', { q })} />}
          columnWrapperStyle={{ gap }}
          contentContainerStyle={{
            gap,
            paddingHorizontal: spacing.xl,
            paddingBottom: insets.bottom + spacing.xxl,
          }}
          renderItem={({ item: c }) => {
            const selected = prefs.cityId === c.id;
            const note = !c.enabled
              ? t('city.comingSoon')
              : !c.services.local
                ? t('city.intercityOnly')
                : null;
            return (
              <PressableScale
                haptic
                disabled={!c.enabled}
                onPress={() => void choose(c)}
                accessibilityRole="button"
                accessibilityState={{ disabled: !c.enabled, selected }}
                accessibilityLabel={note ? `${cityName(c, lang)}, ${note}` : cityName(c, lang)}
                style={[
                  styles.tile,
                  {
                    width: tileW,
                    backgroundColor: colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <View
                  style={{
                    borderTopStartRadius: radius.lg - 1,
                    borderTopEndRadius: radius.lg - 1,
                    overflow: 'hidden',
                  }}
                >
                  <CityArt kind={c.artwork} city={c.id} size={tileW - 2} muted={!c.enabled} square />
                </View>
                <View style={styles.tileText}>
                  <Text variant="label" numberOfLines={1} color={c.enabled ? 'text' : 'textMuted'}>
                    {cityName(c, lang)}
                  </Text>
                  {note ? (
                    <Text
                      variant="caption"
                      color="textMuted"
                      numberOfLines={1}
                      style={{ fontSize: 11 }}
                    >
                      {note}
                    </Text>
                  ) : saving === c.id ? (
                    <ContourLoader size={14} />
                  ) : null}
                </View>
                {selected && (
                  <View style={[styles.check, { backgroundColor: colors.primary }]}>
                    <Icon name="check" size={12} tint={colors.textOnPrimary} strokeWidth={3} />
                  </View>
                )}
              </PressableScale>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroLogo: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
  heroBack: { position: 'absolute', start: spacing.lg },
  or: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  tile: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  tileText: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    gap: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  check: {
    position: 'absolute',
    top: 6,
    end: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
