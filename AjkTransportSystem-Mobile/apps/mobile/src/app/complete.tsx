import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { formatPKR } from '@azadmove/i18n';
import {
  Button,
  Card,
  Icon,
  RiverRoute,
  StatusPill,
  Text,
  TextField,
  spacing,
  useLocale,
} from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { RatingStars } from '@/components/Bits';
import { PaymentPanel } from '@/components/PaymentPanel';
import { useDraft } from '@/state/draft';
import { useRide } from '@/state/ride';

/** Trip summary, cash reminder, rating and feedback. */
export default function CompleteScreen() {
  const { t, lang } = useLocale();
  const { ride, rate, clear } = useRide();
  const draft = useDraft();
  const [stars, setStars] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState(false);

  const done = () => {
    clear();
    draft.reset();
    router.replace('/home');
  };

  if (!ride) return null;

  const submit = async () => {
    setBusy(true);
    await rate(stars, feedback.trim()).catch(() => {});
    setBusy(false);
    setThanks(true);
    setTimeout(done, 1200);
  };

  return (
    <Screen
      back={false}
      footer={
        thanks ? null : (
          <>
            <Button
              label={t('complete.submit')}
              fullWidth
              loading={busy}
              disabled={stars === 0}
              onPress={submit}
            />
            <Button label={t('common.skip')} variant="quiet" fullWidth onPress={done} />
          </>
        )
      }
    >
      <View style={{ alignItems: 'center', gap: spacing.md, marginTop: spacing.xl }}>
        <Icon name="check" size={48} color="accent" strokeWidth={2.4} />
        <Text variant="title" align="center">
          {t('complete.title')}
        </Text>
      </View>

      <Card>
        <RiverRoute from={ride.pickup.label} to={ride.dropoff.label} />
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Text color="textMuted">{t('complete.fare')}</Text>
          <Text variant="display" numeric>
            {formatPKR(ride.finalFare ?? ride.agreedFare ?? ride.estimatedFare.total, lang)}
          </Text>
        </View>
        {ride.agreedFare !== undefined && (
          <Text variant="caption" color="textMuted">
            {t('offer.agreed')} · {t('offer.lockedNote')}
          </Text>
        )}
        <PaymentPanel
          payment={ride.payment}
          method={ride.paymentMethod}
          amount={ride.finalFare ?? ride.agreedFare ?? ride.estimatedFare.total}
        />
        {ride.estimatedFare.preview && (
          <StatusPill tone="warning" icon="info" label={t('preview.demoRates')} />
        )}
      </Card>

      {thanks ? (
        <Text variant="heading" align="center" accessibilityRole="alert">
          {t('complete.thanks')}
        </Text>
      ) : (
        <>
          <Text variant="heading" align="center">
            {t('complete.rate', { name: ride.driver?.name ?? '' })}
          </Text>
          <RatingStars value={stars} onChange={setStars} />
          <TextField
            label={t('complete.feedbackPlaceholder')}
            value={feedback}
            onChangeText={setFeedback}
            multiline
            maxLength={500}
          />
        </>
      )}
    </Screen>
  );
}
