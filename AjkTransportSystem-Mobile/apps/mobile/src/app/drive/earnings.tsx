import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { formatDistanceKm, formatPKR } from '@azadmove/i18n';
import { Screen } from '@azadmove/app-core';
import { Card, ListRow, RiverRoute, StateView, Text, spacing, useLocale } from '@azadmove/ui';
import { DriverNav } from '@/driver/components/DriverNav';
import { summariseEarnings, type EarningsEntry } from '@/driver/logic/rules';
import { driverOnly } from '@/driver/components/DriverOnly';
import { driverService } from '@/driver/services';

export default driverOnly(EarningsScreen);

function EarningsScreen() {
  const { t, lang } = useLocale();
  const [data, setData] = useState<{ entries: EarningsEntry[]; at: number }>({
    entries: [],
    at: 0,
  });

  useFocusEffect(
    useCallback(() => {
      driverService
        .earnings()
        .then((entries) => setData({ entries, at: Date.now() }))
        .catch(() => {});
    }, [])
  );

  const { entries } = data;
  const s = summariseEarnings(entries, data.at);
  const when = (ms: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(ms);
    } catch {
      return new Date(ms).toLocaleString();
    }
  };

  const tile = (label: string, total: number, trips: number) => (
    <Card tone="sunken" style={{ flex: 1 }}>
      <Text variant="overline" color="textMuted">
        {label}
      </Text>
      <Text variant="title" numeric>
        {formatPKR(total, lang)}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('driver.tripCount', { n: trips })}
      </Text>
    </Card>
  );

  return (
    <Screen title={t('driver.earningsTitle')} back={false} nav={<DriverNav active="earnings" />}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {tile(t('driver.today'), s.today.total, s.today.trips)}
        {tile(t('driver.thisWeek'), s.week.total, s.week.trips)}
      </View>
      <View>
        <ListRow
          icon="cash"
          title={t('driver.cashCollected')}
          trailing={
            <Text variant="bodyStrong" numeric>
              {formatPKR(s.all.total, lang)}
            </Text>
          }
          showChevron={false}
        />
        <ListRow
          icon="info"
          title={t('driver.commission')}
          subtitle={t('driver.commissionNotSet')}
          showChevron={false}
        />
      </View>
      {entries.length === 0 ? (
        <StateView icon="cash" title={t('driver.earningsTitle')} body={t('driver.earningsEmpty')} />
      ) : (
        entries.map((e) => (
          <Card key={e.id}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text variant="caption" color="textMuted">
                {when(e.at)}
              </Text>
              <Text variant="bodyStrong" numeric>
                {formatPKR(e.fare, lang)}
              </Text>
            </View>
            <RiverRoute from={e.from} to={e.to} height={48} />
            <Text variant="caption" color="textMuted">
              {formatDistanceKm(e.distanceKm, lang)}
            </Text>
          </Card>
        ))
      )}
    </Screen>
  );
}
