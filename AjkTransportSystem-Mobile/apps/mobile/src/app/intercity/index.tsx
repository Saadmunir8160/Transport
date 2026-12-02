import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  BottomSheet,
  Button,
  ContourLoader,
  Icon,
  IconButton,
  ListRow,
  PressableScale,
  StateView,
  StatusPill,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { ServiceError } from '@/services';
import { cityName, type City } from '@/services/cities';
import { intercityService, pkDay, type Departure, type IntercityRoute } from '@/services/intercity';
import { useCities } from '@/state/city';
import { fmtDay, fmtTime } from '@/lib/time';

/**
 * Intercity seat booking, step 1: from / to city, a day, then the real
 * departures AZAD MOVE has scheduled on that route (admins add them). Nothing
 * is shown that is not in the timetable.
 */
export default function IntercitySearch() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { cities, city } = useCities();
  const [chosenFrom, setFrom] = useState<string | null | undefined>(undefined);
  const [to, setTo] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [routes, setRoutes] = useState<IntercityRoute[] | null>(null);
  const [off, setOff] = useState(false);
  const [departures, setDepartures] = useState<{
    key: string;
    list?: Departure[];
    failed?: boolean;
  }>({ key: '' });

  const intercityCities = useMemo(
    () => (cities ?? []).filter((c) => c.enabled && c.services.intercity),
    [cities]
  );
  const byId = (id: string | null) => intercityCities.find((c) => c.id === id) ?? null;

  // start from the passenger's own city when it has intercity service (until they choose)
  const from =
    chosenFrom !== undefined
      ? chosenFrom
      : city?.enabled && city.services.intercity
        ? city.id
        : null;

  useEffect(() => {
    let alive = true;
    intercityService.routes().then(
      (r) => alive && setRoutes(r),
      (e) => {
        if (!alive) return;
        if (e instanceof ServiceError && e.code === 'feature_off') setOff(true);
        setRoutes([]);
      }
    );
    return () => {
      alive = false;
    };
  }, []);

  const route = routes?.find((r) => r.fromCityId === from && r.toCityId === to) ?? null;
  const date = pkDay(day);
  const key = route ? `${route.id}|${date}` : '';

  useEffect(() => {
    if (!route) return;
    let alive = true;
    intercityService.departures(route.id, date).then(
      (list) => alive && setDepartures({ key, list }),
      () => alive && setDepartures({ key, failed: true })
    );
    return () => {
      alive = false;
    };
  }, [route, date, key]);

  const result = departures.key === key ? departures : null;
  // cities you can reach from the chosen origin (and the reverse), so the lists only offer real routes
  const reachable = (side: 'from' | 'to'): City[] => {
    if (!routes) return intercityCities;
    const ids = new Set(
      routes
        .filter((r) => (side === 'to' ? !from || r.fromCityId === from : !to || r.toCityId === to))
        .map((r) => (side === 'to' ? r.toCityId : r.fromCityId))
    );
    return intercityCities.filter((c) => ids.has(c.id));
  };

  if (off) {
    return (
      <Screen title={t('intercity.title')}>
        <StateView
          icon="route"
          title={t('intercity.unavailable')}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={t('intercity.title')}
        right={
          <IconButton
            icon="ticket"
            accessibilityLabel={t('intercity.tickets')}
            onPress={() => router.push('/intercity/tickets')}
          />
        }
      >
        <View
          style={[styles.cities, { borderColor: colors.border, backgroundColor: colors.surface }]}
        >
          <ListRow
            icon="pickup"
            title={byId(from) ? cityName(byId(from)!, lang) : t('intercity.chooseCity')}
            subtitle={t('intercity.from')}
            onPress={() => setPicking('from')}
          />
          <View style={styles.swapRow}>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
            <IconButton
              icon="swap"
              accessibilityLabel={t('intercity.swap')}
              onPress={() => {
                setFrom(to);
                setTo(from);
              }}
            />
          </View>
          <ListRow
            icon="dropoff"
            title={byId(to) ? cityName(byId(to)!, lang) : t('intercity.chooseCity')}
            subtitle={t('intercity.to')}
            onPress={() => setPicking('to')}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="overline" color="textMuted">
            {t('intercity.date')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {Array.from({ length: 7 }, (_, i) => (
              <PressableScale
                key={i}
                haptic
                onPress={() => setDay(i)}
                accessibilityRole="button"
                accessibilityState={{ selected: day === i }}
                style={[
                  styles.day,
                  {
                    borderColor: day === i ? colors.primary : colors.border,
                    backgroundColor: day === i ? colors.accentSoft : colors.surface,
                  },
                ]}
              >
                <Text variant="label">
                  {i === 0
                    ? t('intercity.today')
                    : i === 1
                      ? t('intercity.tomorrow')
                      : fmtDay(pkDay(i), lang)}
                </Text>
              </PressableScale>
            ))}
          </ScrollView>
        </View>

        {!routes ? (
          <ContourLoader size={48} accessibilityLabel={t('common.loading')} />
        ) : !from || !to ? null : !route ? (
          <StateView icon="route" title={t('intercity.noRoute')} />
        ) : !result ? (
          <ContourLoader size={48} accessibilityLabel={t('common.loading')} />
        ) : result.failed ? (
          <StateView
            kind="error"
            title={t('states.errorTitle')}
            body={t('states.errorBody')}
            actionLabel={t('common.retry')}
            onAction={() => setDepartures({ key: '' })}
          />
        ) : !result.list?.length ? (
          <StateView icon="clock" title={t('intercity.noDepartures')} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" color="textMuted">
              {route.departurePoint.label} → {route.arrivalPoint.label} ·{' '}
              {formatMinutes(route.durationMin, lang)}
            </Text>
            {result.list.map((d) => {
              const left = d.seatsLeft ?? 0;
              return (
                <PressableScale
                  key={d.id}
                  haptic
                  disabled={left <= 0}
                  onPress={() => router.push({ pathname: '/intercity/[id]', params: { id: d.id } })}
                  accessibilityRole="button"
                  style={[
                    styles.departure,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: left <= 0 ? 0.55 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="heading">
                      {fmtTime(d.departureAt, lang)} → {fmtTime(d.arrivalAt, lang)}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {t(`intercity.vehicles.${d.vehicle.type}`)} · {d.vehicle.make}
                      {d.operator ? ` · ${d.operator}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
                    <Text variant="bodyStrong">{formatPKR(d.farePerSeat, lang)}</Text>
                    {left > 0 ? (
                      <StatusPill
                        tone={left <= 3 ? 'warning' : 'live'}
                        label={t('intercity.seatsLeft', { n: left })}
                      />
                    ) : (
                      <StatusPill tone="danger" label={t('intercity.full')} />
                    )}
                  </View>
                  <Icon name="forward" color="textMuted" />
                </PressableScale>
              );
            })}
          </View>
        )}
      </Screen>

      <BottomSheet
        visible={!!picking}
        onClose={() => setPicking(null)}
        accessibilityLabel={t('intercity.chooseCity')}
      >
        <Text variant="title">{picking === 'to' ? t('intercity.to') : t('intercity.from')}</Text>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: spacing.xs }}>
          {(picking ? reachable(picking) : []).map((c) => (
            <ListRow
              key={c.id}
              icon="ridge"
              title={cityName(c, lang)}
              subtitle={c.region}
              onPress={() => {
                if (picking === 'from') {
                  setFrom(c.id);
                  if (to === c.id) setTo(null);
                } else {
                  setTo(c.id);
                  if (from === c.id) setFrom(null);
                }
                setPicking(null);
              }}
            />
          ))}
          {picking && reachable(picking).length === 0 && (
            <Text color="textMuted">{t('intercity.noRoute')}</Text>
          )}
        </ScrollView>
        <Button
          label={t('common.close')}
          variant="quiet"
          fullWidth
          onPress={() => setPicking(null)}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  cities: { borderWidth: 1, borderRadius: radius.lg, paddingVertical: spacing.xs },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  day: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  departure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
