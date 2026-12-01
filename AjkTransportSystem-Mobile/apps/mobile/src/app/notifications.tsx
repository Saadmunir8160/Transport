import { useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, ContourLoader, Icon, PressableScale, StateView, Text, radius, spacing, useLocale, useTheme, type IconName } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { MainNav } from '@/components/MainNav';
import { useInbox, type InboxItem } from '@/state/inbox';

const ICON: Record<string, IconName> = {
  'ride.accepted': 'car',
  'ride.no_driver': 'search',
  'trip.cancelled': 'close',
};

function when(ms: number | null, lang: string) {
  if (!ms) return '';
  return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
}

/** Notifications the server sent to this passenger (ride accepted, no driver, cancelled…). */
export default function NotificationsScreen() {
  const { t, lang } = useLocale();
  const { colors } = useTheme();
  const { items, unread, failed, reload, markAllRead } = useInbox();

  // re-read when the tab is opened
  useFocusEffect(useCallback(() => reload(), [reload]));

  const open = (n: InboxItem) => {
    if (n.data?.tripId) router.push(`/history/${n.data.tripId}`);
  };

  return (
    <Screen
      title={t('inbox.title')}
      back={false}
      scroll={false}
      nav={<MainNav active="notifications" />}
      right={unread > 0 ? <Button label={t('inbox.markAll')} variant="quiet" size="md" onPress={() => void markAllRead()} /> : undefined}>
      {failed && !items ? (
        <StateView kind="error" title={t('states.errorTitle')} body={t('states.errorBody')} actionLabel={t('common.retry')} onAction={reload} />
      ) : !items ? (
        <View style={{ alignItems: 'center', paddingTop: spacing.xxxl }}>
          <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl, flexGrow: 1 }}
          ListEmptyComponent={<StateView icon="bell" title={t('inbox.empty')} body={t('inbox.emptyBody')} />}
          renderItem={({ item }) => (
            <PressableScale
              onPress={() => open(item)}
              disabled={!item.data?.tripId}
              pressedScale={0.985}
              accessibilityRole="button"
              accessibilityLabel={`${item.title[lang]}. ${item.body[lang]}`}
              style={[styles.item, { backgroundColor: item.read ? colors.surface : colors.accentSoft, borderColor: item.read ? colors.border : colors.accentSoft }]}>
              <View style={[styles.icon, { backgroundColor: item.read ? colors.surfaceSunken : colors.surface }]}>
                <Icon name={ICON[item.type] ?? 'bell'} size={20} tint={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{item.title[lang]}</Text>
                <Text color="textMuted">{item.body[lang]}</Text>
                <Text variant="caption" color="textMuted">
                  {when(item.createdAt, lang)}
                </Text>
              </View>
              {!item.read && <View style={[styles.dot, { backgroundColor: colors.accent }]} accessibilityLabel="unread" />}
            </PressableScale>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, alignItems: 'flex-start' },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
});
