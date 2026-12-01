import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import type { Language, VerificationStatus } from '@azadmove/shared';
import type { MessageKey } from '@azadmove/i18n';
import { Screen, ThemeChooser } from '@azadmove/app-core';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  ListRow,
  Segmented,
  StatusPill,
  Text,
  spacing,
  useLocale,
  type StatusTone,
} from '@azadmove/ui';
import { DriverNav } from '@/driver/components/DriverNav';
import { driverService } from '@/driver/services';
import { useDuty } from '@/driver/state/duty';
import { useSession } from '@/driver/session';
import { useSwitchToPassenger } from '@/driver/useSwitchToPassenger';

const STATUS: Record<VerificationStatus, { key: MessageKey; tone: StatusTone }> = {
  pending: { key: 'driver.statusPending', tone: 'warning' },
  approved: { key: 'driver.statusApproved', tone: 'success' },
  rejected: { key: 'driver.statusRejected', tone: 'danger' },
  suspended: { key: 'driver.statusSuspended', tone: 'danger' },
};

export default function DriverProfileScreen() {
  const { t, lang, setLang } = useLocale();
  const { session, setProfile, signOut } = useSession();
  const duty = useDuty();
  const toPassenger = useSwitchToPassenger();
  const [confirm, setConfirm] = useState(false);
  if (!session) return null;
  const d = session.driver;
  const st = STATUS[d.verification];

  const changeLang = async (l: Language) => {
    setLang(l);
    try {
      await setProfile(await driverService.updateLanguage(session, l));
    } catch {
      // the language still applies on this phone; the server copy updates next time
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={t('profile.title')} back={false} nav={<DriverNav active="profile" />}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={d.name} size={58} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading">{d.name}</Text>
              <Text color="textMuted" style={{ writingDirection: 'ltr' }}>
                {d.phone}
              </Text>
              <StatusPill tone={st.tone} icon="shield" label={t(st.key)} />
            </View>
          </View>
        </Card>

        <View>
          <ListRow
            icon="star"
            title={t('driver.rating')}
            subtitle={
              d.ratingCount && d.rating !== null
                ? `${d.rating.toFixed(1)} ★ · ${d.ratingCount}`
                : t('driver.noRating')
            }
            showChevron={false}
          />
          <ListRow
            icon={
              d.vehicle.category === 'bike'
                ? 'bike'
                : d.vehicle.category === 'rickshaw'
                  ? 'rickshaw'
                  : 'car'
            }
            title={`${d.vehicle.colour} ${d.vehicle.make} · ${d.vehicle.year}`}
            subtitle={`${t(`ride.categories.${d.vehicle.category}`)} · ${d.vehicle.plate}`}
            showChevron={false}
          />
          <ListRow
            icon="shield"
            title={t('driver.verification')}
            subtitle={`${t('driver.documents')}: ${Object.keys(d.documents).length}/5`}
            onPress={() => router.push('/drive/status')}
          />
          <ListRow
            icon="cash"
            title={t('driver.earningsTitle')}
            onPress={() => router.push('/drive/earnings')}
          />
          <ListRow
            icon="user"
            title={t('mode.switchToPassenger')}
            subtitle={toPassenger.blocked ? t('mode.finishTripFirst') : toPassenger.error}
            onPress={toPassenger.busy || toPassenger.blocked ? undefined : toPassenger.run}
          />
          {__DEV__ && (
            <ListRow
              icon="sliders"
              title={t('profile.designSystem')}
              onPress={() => router.push('/design')}
            />
          )}
        </View>

        <Text variant="overline" color="textMuted">
          {t('profile.language')}
        </Text>
        <Segmented
          options={[
            { value: 'en', label: t('language.english') },
            { value: 'ur', label: t('language.urdu') },
          ]}
          value={lang}
          onChange={changeLang}
        />
        <Text variant="overline" color="textMuted">
          {t('appearance.title')}
        </Text>
        <ThemeChooser />

        <Button
          label={t('profile.signOut')}
          variant="secondary"
          icon="logout"
          fullWidth
          onPress={() => setConfirm(true)}
        />
        <Text variant="caption" color="textMuted" align="center">
          {t('profile.version', { v: Constants.expoConfig?.version ?? '' })}
        </Text>
      </Screen>

      <BottomSheet visible={confirm} onClose={() => setConfirm(false)}>
        <Text variant="heading">{t('profile.signOutConfirm')}</Text>
        <Button
          label={t('profile.signOut')}
          variant="danger"
          fullWidth
          onPress={async () => {
            setConfirm(false);
            if (duty.online) await duty.setOnline(false);
            await signOut();
            router.replace('/sign-in');
          }}
        />
        <Button
          label={t('common.cancel')}
          variant="quiet"
          fullWidth
          onPress={() => setConfirm(false)}
        />
      </BottomSheet>
    </View>
  );
}
