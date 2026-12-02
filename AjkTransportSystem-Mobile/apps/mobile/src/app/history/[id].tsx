import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { formatDistanceKm, formatMinutes } from '@azadmove/i18n';
import { ListRow, StateView, Text, radius, spacing, useLocale } from '@azadmove/ui';
import { Screen, LiveMap } from '@azadmove/app-core';
import { RideSummary } from '@/components/RideSummary';
import { bookingId, RatingStars } from '@/components/Bits';
import { ReportProblem } from '@/components/ReportProblem';
import { rideService, type Ride } from '@/services';
import { useNetwork } from '@/state/hooks';

export default function RideDetailScreen() {
  const { t, lang } = useLocale();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const { data: network } = useNetwork();
  const [ride, setRide] = useState<Ride | null | undefined>(undefined);

  useEffect(() => {
    rideService
      .get(id)
      .then(setRide)
      .catch(() => setRide(null));
  }, [id]);

  if (ride === undefined) return <Screen title={t('history.details')}>{null}</Screen>;
  if (ride === null) {
    return (
      <Screen title={t('history.details')}>
        <StateView kind="error" title={t('states.errorTitle')} body={t('states.errorBody')} />
      </Screen>
    );
  }

  return (
    <Screen title={t('history.details')}>
      <View style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
        <LiveMap
          width={width - spacing.xl * 2}
          height={220}
          padding={28}
          places={network?.places}
          segments={network?.segments}
          route={ride.route.path}
          markers={[
            { id: 'p', kind: 'pickup', lat: ride.pickup.lat, lng: ride.pickup.lng },
            { id: 'd', kind: 'dropoff', lat: ride.dropoff.lat, lng: ride.dropoff.lng },
          ]}
        />
      </View>
      <RideSummary ride={ride} />
      <ListRow icon="info" title={t('booking.bookingId')} subtitle={bookingId(ride.id)} showChevron={false} />
      <ListRow icon="route" title={formatDistanceKm(ride.route.distanceKm, lang)} subtitle={formatMinutes(ride.route.durationMin, lang)} showChevron={false} />
      {ride.driver && <ListRow icon="user" title={ride.driver.name} subtitle={`${ride.driver.vehicle.model} · ${ride.driver.vehicle.plate}`} showChevron={false} />}
      {ride.status === 'completed' && (
        <View style={{ gap: spacing.sm }}>
          <Text variant="overline" color="textMuted">
            {t('history.yourRating')}
          </Text>
          {ride.rating ? <RatingStars value={ride.rating} size={28} /> : <Text color="textMuted">{t('history.notRated')}</Text>}
          {ride.feedback ? <Text>{ride.feedback}</Text> : null}
        </View>
      )}
      {ride.status !== 'searching' && ride.status !== 'no_driver' && <ReportProblem rideId={ride.id} />}
    </Screen>
  );
}
