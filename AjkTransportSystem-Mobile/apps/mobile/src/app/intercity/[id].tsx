import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  Button,
  Card,
  ContourLoader,
  Icon,
  PressableScale,
  StateView,
  StatusPill,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { LiveMap, Screen } from '@azadmove/app-core';
import { ServiceError } from '@/services';
import { intercityService, type Departure, type IntercityRoute } from '@/services/intercity';
import { fmtDateTime, fmtTime } from '@/lib/time';

const MAX_SEATS = 6; // the server's limit per booking

type Data = { schedule: Departure; route: IntercityRoute | null; taken: number[] };

/** Intercity step 2: the vehicle's seat map (booked seats from the server), choose seats, book. */
export default function SeatScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [mine, setMine] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<{
    bookingRef: string;
    seats: number[];
    total: number;
  } | null>(null);

  const fetchSeats = useCallback(
    () =>
      intercityService.seatMap(id).then(
        (d) => {
          setData(d);
          // a seat someone else took meanwhile is no longer yours to choose
          setMine((m) => m.filter((n) => !d.taken.includes(n)));
        },
        () => setFailed(true)
      ),
    [id]
  );
  useEffect(() => void fetchSeats(), [fetchSeats]);
  const load = () => {
    setFailed(false);
    void fetchSeats();
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const { seats, seatsPerRow } = data.schedule.vehicle;
    const per = Math.max(1, seatsPerRow || 4);
    return Array.from({ length: Math.ceil(seats / per) }, (_, r) =>
      Array.from({ length: per }, (_, c) => r * per + c + 1).filter((n) => n <= seats)
    );
  }, [data]);

  const toggle = (n: number) => {
    setError(null);
    setMine((m) =>
      m.includes(n)
        ? m.filter((x) => x !== n)
        : m.length >= MAX_SEATS
          ? m
          : [...m, n].sort((a, b) => a - b)
    );
  };

  const book = async () => {
    if (!data || !mine.length) return;
    setBusy(true);
    setError(null);
    try {
      setBooked(await intercityService.book(data.schedule.id, mine));
    } catch (e) {
      const code = e instanceof ServiceError ? e.code : '';
      setError(
        code === 'seat_taken'
          ? t('intercity.seatTakenError')
          : code === 'booking_closed'
            ? t('intercity.closed')
            : t('states.errorBody')
      );
      if (code === 'seat_taken') load();
    } finally {
      setBusy(false);
    }
  };

  if (failed) {
    return (
      <Screen title={t('intercity.chooseSeats')}>
        <StateView
          kind="error"
          title={t('states.errorTitle')}
          body={t('states.errorBody')}
          actionLabel={t('common.retry')}
          onAction={load}
        />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen title={t('intercity.chooseSeats')}>
        <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  const { schedule: s, route } = data;

  if (booked) {
    return (
      <Screen
        title={t('intercity.booked')}
        back={false}
        footer={
          <>
            <Button
              label={t('intercity.tickets')}
              fullWidth
              icon="ticket"
              onPress={() => router.replace('/intercity/tickets')}
            />
            <Button
              label={t('booking.backHome')}
              fullWidth
              variant="quiet"
              onPress={() => router.replace('/home')}
            />
          </>
        }
      >
        <Card tone="accent">
          <Text variant="overline" color="textMuted">
            {t('intercity.reference')}
          </Text>
          <Text
            variant="display"
            selectable
            accessibilityLabel={booked.bookingRef.split('').join(' ')}
          >
            {booked.bookingRef}
          </Text>
        </Card>
        <Text color="textMuted">{t('intercity.bookedBody')}</Text>
        <Card>
          <Text variant="bodyStrong">
            {t('intercity.departure', { time: fmtDateTime(s.departureAt, lang) })}
          </Text>
          {route && (
            <Text color="textMuted">
              {t('intercity.boardAt', { place: route.departurePoint.label })}
            </Text>
          )}
          <Text color="textMuted">{t('intercity.seats', { list: booked.seats.join(', ') })}</Text>
          <Text variant="heading">{formatPKR(booked.total, lang)}</Text>
        </Card>
      </Screen>
    );
  }

  const seatSize = Math.min(
    56,
    (width - spacing.xl * 2 - spacing.lg * 2 - spacing.sm * 4) / Math.max(rows[0]?.length ?? 4, 4)
  );
  const total = mine.length * s.farePerSeat;

  return (
    <Screen
      title={t('intercity.chooseSeats')}
      footer={
        <>
          {error && (
            <Text color="danger" accessibilityRole="alert">
              {error}
            </Text>
          )}
          <Button
            label={
              !mine.length
                ? t('intercity.chooseSeats')
                : mine.length === 1
                  ? t('intercity.bookOne', { total: formatPKR(total, lang) })
                  : t('intercity.book', { n: mine.length, total: formatPKR(total, lang) })
            }
            fullWidth
            disabled={!mine.length}
            loading={busy}
            onPress={() => void book()}
          />
        </>
      }
    >
      {route && route.path.length > 1 && (
        <View style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
          <LiveMap
            width={width - spacing.xl * 2}
            height={170}
            route={route.path}
            markers={[
              {
                id: 'a',
                kind: 'pickup',
                lat: route.departurePoint.lat,
                lng: route.departurePoint.lng,
              },
              {
                id: 'b',
                kind: 'dropoff',
                lat: route.arrivalPoint.lat,
                lng: route.arrivalPoint.lng,
              },
            ]}
            padding={24}
          />
        </View>
      )}
      {route?.pathSource === 'straight' && (
        <StatusPill tone="neutral" icon="info" label={t('intercity.approxRoute')} />
      )}

      <Card>
        <Text variant="heading">
          {fmtTime(s.departureAt, lang)} → {fmtTime(s.arrivalAt, lang)}
        </Text>
        <Text color="textMuted">
          {fmtDateTime(s.departureAt, lang)}
          {route ? ` · ${formatMinutes(route.durationMin, lang)}` : ''}
        </Text>
        {route && (
          <Text color="textMuted">
            {t('intercity.boardAt', { place: route.departurePoint.label })}
          </Text>
        )}
        <Text color="textMuted">
          {t(`intercity.vehicles.${s.vehicle.type}`)} · {s.vehicle.make} · {s.vehicle.plate}
        </Text>
        {!!s.operator && (
          <Text color="textMuted">{t('intercity.operator', { name: s.operator })}</Text>
        )}
        <Text variant="bodyStrong">
          {t('intercity.perSeat', { fare: formatPKR(s.farePerSeat, lang) })}
        </Text>
      </Card>

      <Text variant="caption" color="textMuted">
        {t('intercity.seatHint', { n: MAX_SEATS })}
      </Text>

      <View
        style={[styles.vehicle, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <View style={[styles.row, { justifyContent: 'flex-end' }]}>
          <View
            style={[
              styles.seat,
              {
                width: seatSize,
                height: seatSize,
                borderColor: colors.border,
                backgroundColor: colors.surfaceSunken,
              },
            ]}
            accessibilityLabel={t('intercity.driverSeat')}
          >
            <Icon name="user" size={18} color="textMuted" />
          </View>
        </View>
        {rows.map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((n) => {
              const taken = data.taken.includes(n);
              const selected = mine.includes(n);
              return (
                <PressableScale
                  key={n}
                  haptic
                  disabled={taken}
                  onPress={() => toggle(n)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: taken, selected }}
                  accessibilityLabel={`${n} · ${taken ? t('intercity.seatTaken') : selected ? t('intercity.seatMine') : t('intercity.seatFree')}`}
                  style={[
                    styles.seat,
                    {
                      width: seatSize,
                      height: seatSize,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: taken
                        ? colors.surfaceSunken
                        : selected
                          ? colors.primary
                          : colors.surface,
                    },
                  ]}
                >
                  {taken ? (
                    <Icon name="close" size={16} color="textMuted" />
                  ) : (
                    <Text
                      variant="label"
                      style={{ color: selected ? colors.textOnPrimary : colors.text }}
                    >
                      {n}
                    </Text>
                  )}
                </PressableScale>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <Legend color={colors.surface} border={colors.border} label={t('intercity.seatFree')} />
        <Legend color={colors.primary} border={colors.primary} label={t('intercity.seatMine')} />
        <Legend
          color={colors.surfaceSunken}
          border={colors.border}
          label={t('intercity.seatTaken')}
        />
      </View>
    </Screen>
  );
}

function Legend({ color, border, label }: { color: string; border: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View
        style={{
          width: 16,
          height: 16,
          borderRadius: 4,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: color,
        }}
      />
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  vehicle: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  seat: {
    borderWidth: 1.5,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flexDirection: 'row', gap: spacing.lg, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
