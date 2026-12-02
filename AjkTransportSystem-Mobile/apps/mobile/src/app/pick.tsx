import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { LatLng } from '@azadmove/shared';
import { Button, Icon, IconButton, Text, radius, spacing, useLocale, useTheme } from '@azadmove/ui';
import { LiveMap } from '@azadmove/app-core';
import { cityService } from '@/services/cities';
import { useCities } from '@/state/city';
import { useDraft } from '@/state/draft';
import { useCurrentLocation, useNetwork } from '@/state/hooks';

type Field = 'pickup' | 'dropoff';

/**
 * Set pickup or drop-off by moving the map under a fixed centre pin. When the
 * map stops, the point is turned into an address by our server (reverse
 * geocoding; the provider key never reaches the phone). The exact pinned
 * coordinates are what gets booked, whatever the address says.
 */
export default function PickScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { field = 'dropoff' } = useLocalSearchParams<{ field?: Field }>();
  const draft = useDraft();
  const location = useCurrentLocation();
  const { city } = useCities();
  const { data: network } = useNetwork();
  const canMove = Platform.OS === 'android';

  // where the map opens: the stop already chosen, else the phone, else the city centre
  const existing = field === 'pickup' ? draft.pickup : draft.dropoff;
  const [start] = useState<LatLng | null>(() =>
    existing ? { lat: existing.lat, lng: existing.lng } : null
  );
  const initial = start ?? (location.status === 'ok' ? location.coords : (city?.center ?? null));

  const [center, setCenter] = useState<LatLng | null>(null);
  // the address is tagged with the point it describes: while the map moves on, "Finding the address…" shows
  const [found, setFound] = useState<{
    key: string;
    address: { title: string; subtitle: string } | null;
  }>({ key: '', address: null });
  const centerKey = center ? `${center.lat.toFixed(6)},${center.lng.toFixed(6)}|${lang}` : '';
  const looking = !!center && found.key !== centerKey;
  const address = looking ? null : found.address;

  useEffect(() => {
    if (!center) return;
    let alive = true;
    const timer = setTimeout(() => {
      cityService.reverse(center, lang).then(
        (r) =>
          alive &&
          setFound({
            key: centerKey,
            address: r ? { title: r.title, subtitle: r.subtitle } : null,
          }),
        () => alive && setFound({ key: centerKey, address: null })
      );
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [center, lang, centerKey]);

  const fit = useMemo(() => (initial ? [initial] : undefined), [initial]);

  const confirm = () => {
    if (!center) return;
    const stop = {
      label: address?.title || t('pick.unknown'),
      sublabel: address?.subtitle || undefined,
      lat: center.lat,
      lng: center.lng,
    };
    if (field === 'pickup') draft.setPickup(stop);
    else draft.setDropoff(stop);
    const pickup = field === 'pickup' ? stop : draft.pickup;
    const dropoff = field === 'dropoff' ? stop : draft.dropoff;
    if (pickup && dropoff) router.replace('/quote');
    else if (!dropoff) router.replace({ pathname: '/search', params: { field: 'dropoff' } });
    else router.replace({ pathname: '/search', params: { field: 'pickup' } });
  };

  const panelH = 190 + insets.bottom;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <LiveMap
        width={width}
        height={height}
        topInset={insets.top + 56}
        bottomInset={panelH}
        padding={0}
        places={network?.places}
        segments={network?.segments}
        fit={fit}
        markers={location.status === 'ok' ? [{ id: 'me', kind: 'me', ...location.coords }] : []}
        onCameraIdle={(c) => setCenter(c)}
      />

      {/* the fixed pin: its tip marks the centre of the visible map */}
      {canMove && (
        <View
          pointerEvents="none"
          style={[
            styles.pinWrap,
            { top: insets.top + 56 + (height - insets.top - 56 - panelH) / 2 - 53 },
          ]}
        >
          <View
            style={[
              styles.pinHead,
              { backgroundColor: colors.primary, borderColor: colors.surface },
            ]}
          >
            <Icon
              name={field === 'pickup' ? 'pickup' : 'dropoff'}
              size={18}
              tint={colors.textOnPrimary}
            />
          </View>
          <View style={[styles.pinStem, { backgroundColor: colors.primary }]} />
          <View style={[styles.pinDot, { backgroundColor: colors.text }]} />
        </View>
      )}

      <View style={[styles.top, { top: insets.top + spacing.sm }]}>
        <IconButton
          icon="back"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
        <View
          style={[styles.title, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text variant="label" numberOfLines={1}>
            {t(field === 'pickup' ? 'pick.pickupTitle' : 'pick.dropoffTitle')}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.panel,
          {
            height: panelH,
            paddingBottom: insets.bottom + spacing.lg,
            backgroundColor: colors.surfaceRaised,
            shadowColor: colors.shadow,
          },
        ]}
      >
        {canMove ? (
          <>
            <Text variant="caption" color="textMuted">
              {t('pick.hint')}
            </Text>
            <View style={{ gap: 2, minHeight: 44 }} accessibilityLiveRegion="polite">
              <Text variant="bodyStrong" numberOfLines={1}>
                {looking || !center ? t('pick.finding') : address?.title || t('pick.unknown')}
              </Text>
              {!looking && !!address?.subtitle && (
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {address.subtitle}
                </Text>
              )}
            </View>
            <Button
              label={t(field === 'pickup' ? 'pick.confirmPickup' : 'pick.confirmDropoff')}
              fullWidth
              disabled={!center || looking}
              onPress={confirm}
            />
          </>
        ) : (
          <>
            <Text color="textMuted">{t('pick.androidOnly')}</Text>
            <Button
              label={t('booking.searchDestination')}
              fullWidth
              variant="secondary"
              icon="search"
              onPress={() => router.replace({ pathname: '/search', params: { field } })}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    position: 'absolute',
    start: spacing.lg,
    end: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pinWrap: { position: 'absolute', alignSelf: 'center', alignItems: 'center' },
  pinHead: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinStem: { width: 3, height: 14 },
  pinDot: { width: 6, height: 6, borderRadius: 3, opacity: 0.5 },
  panel: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.md,
    borderTopStartRadius: radius.sheet,
    borderTopEndRadius: radius.sheet,
    elevation: 12,
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
});
