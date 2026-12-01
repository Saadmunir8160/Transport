import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { formatPKR } from '@azadmove/i18n';
import { RatingStars, Screen } from '@azadmove/app-core';
import { Button, Card, Icon, RiverRoute, StatusPill, Text, spacing, useLocale } from '@azadmove/ui';
import { driverOnly } from '@/driver/components/DriverOnly';
import { driverService } from '@/driver/services';
import { useDuty } from '@/driver/state/duty';

/** End of trip: show the fare to collect in cash, then rate the passenger. */
export default driverOnly(CollectScreen);

function CollectScreen() {
  const { t, lang } = useLocale();
  const { trip, clearTrip } = useDuty();
  const [collected, setCollected] = useState(false);
  const [stars, setStars] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!trip) return null;
  const fare = trip.finalFare ?? trip.agreedFare ?? trip.offer.fare.total;
  // a digital payment is confirmed by the gateway to the server, never by the driver
  const digital = trip.paymentMethod === 'jazzcash' || trip.paymentMethod === 'easypaisa';
  const payStatus = trip.payment?.status ?? 'pending';
  const done = collected || payStatus === 'paid';

  const finish = async () => {
    if (stars) await driverService.ratePassenger(trip.id, stars).catch(() => {});
    clearTrip();
    router.replace('/drive/home');
  };

  // the payment is only marked collected once the server has recorded it
  const confirmCash = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await driverService.cashCollected(trip.id);
      setCollected(true);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      back={false}
      footer={
        done || digital ? (
          <Button label={t('common.done')} fullWidth onPress={finish} />
        ) : (
          <Button
            label={t('driver.collected')}
            icon="cash"
            fullWidth
            loading={saving}
            onPress={confirmCash}
          />
        )
      }
    >
      <View style={{ alignItems: 'center', gap: spacing.md, marginTop: spacing.xl }}>
        <Icon name="cash" size={48} color="accent" />
        <Text variant="title" align="center">
          {digital ? t(`pay.${trip.paymentMethod}`) : t('driver.collectTitle')}
        </Text>
        <Text variant="display" numeric style={{ fontSize: 44, lineHeight: 52 }}>
          {formatPKR(fare, lang)}
        </Text>
        <Text color="textMuted" align="center">
          {digital
            ? t('pay.digitalPending', {
                amount: formatPKR(fare, lang),
                method: t(`pay.${trip.paymentMethod}`),
              })
            : t('driver.collectBody')}
        </Text>
        {trip.agreedFare !== undefined && (
          <Text variant="caption" color="textMuted" align="center">
            {t('offer.agreed')} · {t('offer.lockedNote')}
          </Text>
        )}
        <StatusPill
          tone={payStatus === 'paid' ? 'success' : payStatus === 'failed' ? 'danger' : 'warning'}
          label={t(`pay.status_${payStatus}`)}
        />
        {trip.offer.fare.preview && (
          <StatusPill tone="warning" icon="info" label={t('preview.demoRates')} />
        )}
        {failed && <StatusPill tone="danger" icon="alert" label={t('states.errorBody')} />}
      </View>
      <Card>
        <RiverRoute from={trip.offer.pickup.label} to={trip.offer.dropoff.label} />
      </Card>
      {(done || digital) && (
        <>
          <Text variant="heading" align="center">
            {t('driver.ratePassenger', { name: trip.offer.passenger.name })}
          </Text>
          <RatingStars value={stars} onChange={setStars} />
        </>
      )}
    </Screen>
  );
}
