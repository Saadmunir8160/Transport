import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { formatPKR } from '@azadmove/i18n';
import {
  BottomSheet,
  Button,
  Card,
  ContourLoader,
  StateView,
  StatusPill,
  Text,
  spacing,
  useLocale,
} from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { ServiceError } from '@/services';
import { cityName } from '@/services/cities';
import { intercityService, type Ticket } from '@/services/intercity';
import { useCities } from '@/state/city';
import { fmtDateTime } from '@/lib/time';

/** Intercity step 3: the passenger's bookings, newest first; cancel up to 1 hour before departure. */
export default function TicketsScreen() {
  const { t, lang } = useLocale();
  const { cities } = useCities();
  const [list, setList] = useState<Ticket[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  // "now" for deciding which tickets can still be cancelled, refreshed with every load
  const [now, setNow] = useState(Date.now);
  const fetchTickets = useCallback(
    () =>
      intercityService.tickets().then(
        (l) => {
          setNow(Date.now());
          setList(l);
        },
        () => setFailed(true)
      ),
    []
  );
  useEffect(() => void fetchTickets(), [fetchTickets]);
  const load = () => {
    setFailed(false);
    void fetchTickets();
  };

  const name = (id?: string) => {
    const c = cities?.find((x) => x.id === id);
    return c ? cityName(c, lang) : (id ?? '');
  };

  const cancel = async (ref: string) => {
    setConfirm(null);
    setBusy(ref);
    setError(null);
    try {
      await intercityService.cancel(ref);
      load();
    } catch (e) {
      setError(
        e instanceof ServiceError && e.code === 'too_late'
          ? t('intercity.tooLate')
          : t('states.errorBody')
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={t('intercity.tickets')}>
        {error && (
          <Text color="danger" accessibilityRole="alert">
            {error}
          </Text>
        )}
        {failed ? (
          <StateView
            kind="error"
            title={t('states.errorTitle')}
            body={t('states.errorBody')}
            actionLabel={t('common.retry')}
            onAction={load}
          />
        ) : !list ? (
          <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
        ) : !list.length ? (
          <StateView icon="ticket" title={t('intercity.tickets')} body={t('intercity.noTickets')} />
        ) : (
          list.map((tk) => {
            const live =
              tk.status === 'confirmed' &&
              !!tk.schedule &&
              tk.schedule.status !== 'cancelled' &&
              tk.schedule.departureAt > now;
            return (
              <Card key={tk.bookingRef}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="heading" style={{ flex: 1 }}>
                    {name(tk.route?.fromCityId)} → {name(tk.route?.toCityId)}
                  </Text>
                  {tk.status === 'cancelled' || tk.schedule?.status === 'cancelled' ? (
                    <StatusPill tone="danger" label={t('intercity.cancelled')} />
                  ) : tk.schedule ? (
                    <StatusPill
                      tone={live ? 'live' : 'neutral'}
                      label={t(`intercity.statuses.${tk.schedule.status}`)}
                    />
                  ) : null}
                </View>
                {tk.schedule && (
                  <Text color="textMuted">
                    {t('intercity.departure', { time: fmtDateTime(tk.schedule.departureAt, lang) })}
                  </Text>
                )}
                {tk.route && (
                  <Text color="textMuted">
                    {t('intercity.boardAt', { place: tk.route.departurePoint.label })}
                  </Text>
                )}
                <Text color="textMuted">{t('intercity.seats', { list: tk.seats.join(', ') })}</Text>
                <Text variant="bodyStrong">
                  {t('intercity.reference')}: {tk.bookingRef} · {formatPKR(tk.total, lang)}
                </Text>
                {live && (
                  <Button
                    label={t('intercity.cancel')}
                    variant="secondary"
                    size="md"
                    loading={busy === tk.bookingRef}
                    onPress={() => setConfirm(tk.bookingRef)}
                  />
                )}
              </Card>
            );
          })
        )}
      </Screen>
      <BottomSheet
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        accessibilityLabel={t('intercity.cancel')}
      >
        <Text variant="title">{t('intercity.cancel')}</Text>
        <Text color="textMuted">{t('intercity.cancelConfirm')}</Text>
        <Button
          label={t('intercity.cancel')}
          variant="danger"
          fullWidth
          onPress={() => confirm && void cancel(confirm)}
        />
        <Button
          label={t('common.back')}
          variant="quiet"
          fullWidth
          onPress={() => setConfirm(null)}
        />
      </BottomSheet>
    </View>
  );
}
