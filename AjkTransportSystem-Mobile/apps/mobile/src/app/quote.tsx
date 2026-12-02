import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import { haversineKm, type RideCategory } from '@azadmove/shared';
import { formatDistanceKm, formatMinutes, formatPKR } from '@azadmove/i18n';
import {
  BottomSheet,
  Button,
  ContourLoader,
  DraggableSheet,
  IconButton,
  ListRow,
  Segmented,
  StateView,
  StatusPill,
  Text,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { LiveMap } from '@azadmove/app-core';
import { CategoryTile, FareBreakdownView } from '@/components/Bits';
import { MapTopBar } from '@/components/MapTopBar';
import { RoutePanel } from '@/components/RoutePanel';
import { OfferStepper, PaymentPicker, WishesField } from '@/components/BookingOptions';
import { rideService, ServiceError, type PaymentMethod, type Quote } from '@/services';
import { useDraft } from '@/state/draft';
import { useNetwork } from '@/state/hooks';
import { useRide } from '@/state/ride';

/**
 * Choose a ride, map first: the route Dijkstra chose (road-shaped when the
 * maps provider has a line) between the pickup and destination pins, the
 * pickup / destination card on top, and a sheet with the vehicle types that
 * have admin-set fares, the estimate and "Book ride".
 */
export default function QuoteScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { pickup, dropoff, optimize, setOptimize } = useDraft();
  const { data: network } = useNetwork();
  const { request } = useRide();
  const [category, setCategory] = useState<RideCategory>('car');
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheetH, setSheetH] = useState(height * 0.45);
  const [recenter, setRecenter] = useState(0);
  // results are tagged with the request they answer, so a slow reply for an
  // old route (e.g. after switching Fastest/Shortest) is never shown
  const [result, setResult] = useState<{
    key: string;
    quote?: Quote;
    failed?: boolean;
    outside?: boolean;
  }>({ key: '' });

  const same = !!pickup && !!dropoff && haversineKm(pickup, dropoff) < 0.05;
  const key =
    pickup && dropoff
      ? `${pickup.lat},${pickup.lng}|${dropoff.lat},${dropoff.lng}|${optimize}|${attempt}`
      : '';

  useEffect(() => {
    if (!key || same || !pickup || !dropoff) return;
    let alive = true;
    rideService
      .quote(pickup, dropoff, optimize)
      .then((q) => alive && setResult({ key, quote: q }))
      .catch(
        (e) =>
          alive &&
          setResult({
            key,
            failed: true,
            outside: e instanceof ServiceError && e.code === 'outside_service_area',
          })
      );
    return () => {
      alive = false;
    };
  }, [key, same, pickup, dropoff, optimize]);

  const quote = result.key === key ? (result.quote ?? null) : null;
  const failed = result.key === key && !!result.failed;
  const outside = failed && !!result.outside;
  const load = useCallback(() => setAttempt((a) => a + 1), []);

  // only vehicle types with an admin-set fare are offered; fall back to the first one
  const selected: RideCategory | undefined = quote?.options.some((o) => o.category === category)
    ? category
    : quote?.options[0]?.category;
  const option = quote?.options.find((o) => o.category === selected);
  const noFares = !!quote && quote.options.length === 0;
  const offersMode =
    quote?.bookingMode === 'offers' && !!option?.offer && option.recommended !== undefined;

  // the passenger's offer for the selected vehicle type (starts at the recommended fare)
  const [offer, setOffer] = useState<{ category: string; amount: number } | null>(null);
  const offeredFare = offersMode
    ? offer && offer.category === selected
      ? offer.amount
      : option!.recommended!
    : undefined;
  const [comment, setComment] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const usable = quote?.paymentMethods ?? ['cash'];
  const paymentMethod: PaymentMethod = usable.includes(method) ? method : (usable[0] ?? 'cash');
  const [bookError, setBookError] = useState<string | null>(null);

  const submit = async () => {
    if (!quote || !selected) return;
    setBusy(true);
    setBookError(null);
    try {
      await request(quote, selected, { comment, paymentMethod, offeredFare });
      router.replace('/finding');
    } catch (e) {
      const code = e instanceof ServiceError ? e.code : '';
      if (code === 'quote_expired') load();
      else if (code === 'active_ride_exists') router.replace('/home');
      else if (code === 'offer_out_of_range' && option?.offer)
        setBookError(
          t('offer.outOfRange', {
            min: formatPKR(option.offer.min, lang),
            max: formatPKR(option.offer.max, lang),
          })
        );
      else if (code === 'payment_method_unavailable') setBookError(t('pay.unavailable'));
      else if (code === 'comment_too_long' || code === 'validation_failed')
        setBookError((e as Error).message);
      else
        setResult({
          key,
          failed: true,
          outside: code === 'outside_service_area',
        });
    } finally {
      setBusy(false);
    }
  };

  const change = (field: 'pickup' | 'dropoff') =>
    router.push({ pathname: '/search', params: { field } });

  // without both ends there is nothing to price, and the sheet would spin forever
  if (!pickup || !dropoff) return <Redirect href="/home" />;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        topInset={insets.top + 190}
        bottomInset={sheetH}
        padding={40}
        places={network?.places}
        segments={network?.segments}
        route={quote?.shape ?? quote?.route.path}
        markers={[
          ...(pickup
            ? [{ id: 'p', kind: 'pickup' as const, lat: pickup.lat, lng: pickup.lng }]
            : []),
          ...(dropoff
            ? [{ id: 'd', kind: 'dropoff' as const, lat: dropoff.lat, lng: dropoff.lng }]
            : []),
        ]}
        fit={
          pickup && dropoff
            ? [pickup, dropoff, ...(quote?.shape ?? quote?.route.path ?? [])]
            : undefined
        }
        recenterKey={recenter}
      />

      <View style={[styles.top, { top: insets.top + spacing.sm }]}>
        <MapTopBar leading="back" />
        <RoutePanel
          pickup={{
            title: pickup?.label ?? null,
            placeholder: t('home.choosePickup'),
            onPress: () => change('pickup'),
          }}
          dropoff={{
            title: dropoff?.label ?? null,
            placeholder: t('home.whereTo'),
            onPress: () => change('dropoff'),
          }}
          action={{
            icon: 'search',
            label: t('places.searchPlaceholder'),
            onPress: () => change('dropoff'),
          }}
        />
      </View>

      <View style={[styles.recenter, { bottom: sheetH + spacing.md }]}>
        <IconButton
          icon="locate"
          accessibilityLabel={t('map.recenter')}
          onPress={() => setRecenter((n) => n + 1)}
        />
      </View>

      <DraggableSheet
        peek={230 + insets.bottom}
        onVisibleHeight={setSheetH}
        footer={
          <View
            style={[
              styles.footer,
              { paddingBottom: insets.bottom + spacing.md, borderTopColor: colors.border },
            ]}
          >
            {option && quote && (
              <View style={styles.estimate}>
                <View style={{ flex: 1 }}>
                  <Text variant="caption" color="textMuted">
                    {offersMode ? t('offer.yourOffer') : t('booking.estimatedFare')} ·{' '}
                    {t(`pay.${paymentMethod}`)}
                  </Text>
                  <Text variant="title" numeric>
                    {formatPKR(offeredFare ?? option.fare.total, lang)}
                  </Text>
                </View>
                <Text variant="heading" numeric color="textMuted">
                  ~ {formatMinutes(quote.route.durationMin, lang)}
                </Text>
              </View>
            )}
            {bookError && (
              <Text color="danger" accessibilityRole="alert">
                {bookError}
              </Text>
            )}
            <Button
              label={
                offersMode && offeredFare !== undefined
                  ? t('offer.findDrivers', { fare: formatPKR(offeredFare, lang) })
                  : t('booking.bookRide')
              }
              fullWidth
              loading={busy}
              disabled={!quote || same || !selected}
              onPress={submit}
            />
          </View>
        }
      >
        <ScrollView
          contentContainerStyle={{ gap: spacing.md }}
          // short enough that the route stays visible between the top panel and the sheet; the rest scrolls
          style={{ maxHeight: height * 0.32 }}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {same ? (
            <StateView
              kind="error"
              title={t('quote.sameSpot')}
              actionLabel={t('common.back')}
              onAction={() => router.back()}
            />
          ) : outside ? (
            <StateView
              kind="error"
              icon="pin"
              title={t('map.outsideArea')}
              body={t('city.body')}
              actionLabel={t('common.back')}
              onAction={() => router.back()}
            />
          ) : failed ? (
            <StateView
              kind="error"
              title={t('quote.routeFailed')}
              body={t('states.errorBody')}
              actionLabel={t('common.retry')}
              onAction={load}
            />
          ) : !quote ? (
            <View style={styles.loading}>
              <ContourLoader size={56} accessibilityLabel={t('common.loading')} />
            </View>
          ) : noFares ? (
            <StateView kind="empty" title={t('quote.noFares')} />
          ) : (
            <>
              {/* only vehicle types with an admin-set fare are offered */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm }}
                accessibilityRole="radiogroup"
              >
                {quote.options.map((o) => (
                  <CategoryTile
                    key={o.category}
                    category={o.category}
                    fare={o.fare}
                    selected={o.category === selected}
                    onPress={() => setCategory(o.category)}
                  />
                ))}
              </ScrollView>

              {/* offers mode: the passenger names the fare, inside the admin's limits */}
              {offersMode && offeredFare !== undefined && (
                <OfferStepper
                  value={offeredFare}
                  recommended={option!.recommended!}
                  min={option!.offer!.min}
                  max={option!.offer!.max}
                  onChange={(amount) => setOffer({ category: selected!, amount })}
                />
              )}

              <PaymentPicker methods={usable} value={paymentMethod} onChange={setMethod} />
              <WishesField value={comment} onChange={setComment} />

              <View style={{ gap: spacing.xs }}>
                <Text variant="bodyStrong" numeric>
                  {formatDistanceKm(quote.route.distanceKm, lang)} ·{' '}
                  {formatMinutes(quote.route.durationMin, lang)}
                </Text>
                {quote.route.via.length > 0 && (
                  <Text variant="caption" color="textMuted" numberOfLines={2}>
                    {t('quote.via', {
                      places: quote.route.via
                        .slice(0, 4)
                        .map((v) => (lang === 'ur' ? v.name.ur : v.name.en))
                        .join(lang === 'ur' ? '، ' : ', '),
                    })}
                  </Text>
                )}
                {quote.route.approximate && (
                  <StatusPill tone="neutral" icon="info" label={t('quote.approximate')} />
                )}
                {/* fares the admin marked as demo are labelled where the price is shown */}
                {quote.options.some((o) => o.fare.preview) && (
                  <StatusPill tone="warning" icon="info" label={t('preview.demoRates')} />
                )}
              </View>

              <Segmented
                options={[
                  { value: 'time', label: t('quote.fastest'), icon: 'clock' },
                  { value: 'distance', label: t('quote.shortest'), icon: 'route' },
                ]}
                value={optimize}
                onChange={setOptimize}
              />
              <ListRow icon="info" title={t('quote.breakdown')} onPress={() => setSheet(true)} />
            </>
          )}
        </ScrollView>
      </DraggableSheet>

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        accessibilityLabel={t('quote.breakdown')}
      >
        <Text variant="title">{t('quote.breakdown')}</Text>
        {option && quote && (
          <FareBreakdownView
            fare={option.fare}
            km={quote.route.distanceKm}
            minutes={quote.route.durationMin}
          />
        )}
        <Button
          label={t('common.close')}
          variant="secondary"
          fullWidth
          onPress={() => setSheet(false)}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', start: spacing.lg, end: spacing.lg, gap: spacing.md },
  recenter: { position: 'absolute', end: spacing.lg },
  loading: { alignItems: 'center', paddingVertical: spacing.xl },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  estimate: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
});
