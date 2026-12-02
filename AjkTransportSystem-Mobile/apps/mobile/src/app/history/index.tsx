import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ContourLoader, StateView, spacing, useLocale } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { MainNav } from '@/components/MainNav';
import { RideSummary } from '@/components/RideSummary';
import { rideService, type Ride } from '@/services';

export default function HistoryScreen() {
  const { t } = useLocale();
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    rideService.history().then(setRides).catch(() => setFailed(true));
  }, []);

  // refresh whenever the screen comes back into view (e.g. after rating a ride)
  useFocusEffect(load);

  return (
    <Screen title={t('history.title')} back={false} scroll={false} nav={<MainNav active="bookings" />}>
      {failed ? (
        <StateView kind="error" title={t('states.errorTitle')} body={t('states.errorBody')} actionLabel={t('common.retry')} onAction={load} />
      ) : !rides ? (
        <View style={{ alignItems: 'center', paddingTop: spacing.xxxl }}>
          <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
        </View>
      ) : (
        <FlatList
          data={rides}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 }}
          ListEmptyComponent={<StateView icon="history" title={t('states.emptyTitle')} body={t('states.emptyBody')} />}
          renderItem={({ item }) => <RideSummary ride={item} onPress={() => router.push(`/history/${item.id}`)} />}
        />
      )}
    </Screen>
  );
}
