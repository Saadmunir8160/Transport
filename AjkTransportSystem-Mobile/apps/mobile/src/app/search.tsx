import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Language, LatLng, PlaceNode } from '@azadmove/shared';
import { Button, ContourLoader, ListRow, StateView, TextField, spacing, useLocale, type IconName } from '@azadmove/ui';
import { Screen } from '@azadmove/app-core';
import { api } from '@/lib/api';
import { useDraft } from '@/state/draft';
import { nearestPlace, searchPlaces, useCurrentLocation, useNetwork, useSavedPlaces } from '@/state/hooks';
import type { Stop } from '@/services';

type Field = 'pickup' | 'dropoff' | 'save';

interface Result {
  key: string;
  title: string;
  subtitle?: string;
  icon: IconName;
  /** AJK places carry coordinates; Google results are resolved when tapped */
  stop?: Stop;
}

/**
 * Google Places results from our server (the key never reaches the phone).
 * Only used when the server has a key; our AJK places are always shown first
 * and instantly. One random session token per screen keeps Google billing to
 * one session per search.
 */
const newSessionToken = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

function useGoogleSearch(q: string, lang: Language, near?: LatLng) {
  const [state, setState] = useState<{ q: string; results: Result[] }>({ q: '', results: [] });
  // lazy initial state: created once per screen, not on every render
  const [session] = useState(newSessionToken);
  const query = q.trim();
  const lat = near?.lat;
  const lng = near?.lng;

  useEffect(() => {
    if (query.length < 3) return;
    let alive = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ q: query, lang, session });
      if (lat !== undefined && lng !== undefined) {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
      }
      api
        .get<{ source: 'azadmove' | 'google' | 'ors'; id: string; title: string; subtitle: string; lat?: number; lng?: number }[]>(`/api/maps/search?${params.toString()}`)
        .then((list) => {
          if (!alive) return;
          // our own AJK places are already listed from the network; add the provider's results after them.
          // OpenRouteService results come with coordinates; Google ones are resolved when tapped.
          const g: Result[] = list.flatMap((r): Result[] => {
            if (r.source === 'google') return [{ key: `g:${r.id}`, title: r.title, subtitle: r.subtitle, icon: 'search' }];
            if (r.source === 'ors' && r.lat !== undefined && r.lng !== undefined)
              return [{ key: `o:${r.id}`, title: r.title, subtitle: r.subtitle, icon: 'search', stop: { label: r.title, sublabel: r.subtitle, lat: r.lat, lng: r.lng } }];
            return [];
          });
          setState({ q: query, results: g });
        })
        .catch(() => alive && setState({ q: query, results: [] }));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, lang, lat, lng, session]);

  const resolve = useCallback(
    async (key: string): Promise<Stop | null> => {
      const id = key.slice(2);
      try {
        const p = await api.get<{ title: string; subtitle: string; lat: number; lng: number }>(`/api/maps/place/${encodeURIComponent(id)}?lang=${lang}&session=${session}`);
        return { label: p.title, sublabel: p.subtitle, lat: p.lat, lng: p.lng };
      } catch {
        return null;
      }
    },
    [lang, session]
  );

  const current = state.q === query && query.length >= 3;
  return { results: current ? state.results : [], loading: query.length >= 3 && !current, resolve };
}

/** Pick a place from the AJK network, the phone's location or saved places. */
export default function SearchScreen() {
  const { t, lang } = useLocale();
  const { field = 'dropoff' } = useLocalSearchParams<{ field?: Field }>();
  const draft = useDraft();
  const saved = useSavedPlaces();
  const location = useCurrentLocation();
  const { data, error, reload } = useNetwork();
  const [q, setQ] = useState('');
  const [toSave, setToSave] = useState<Stop | null>(null);
  const [label, setLabel] = useState('');

  const nameOf = (p: PlaceNode) => (lang === 'ur' ? p.name.ur : p.name.en);
  const near = location.status === 'ok' ? location.coords : undefined;
  const local = useMemo(() => (data ? searchPlaces(data.places, q, q ? undefined : near) : []), [data, q, near]);
  const google = useGoogleSearch(q, lang, near);
  const results: Result[] = useMemo(
    () => [
      ...local.map((p) => ({ key: p.id, title: nameOf(p), subtitle: p.district, icon: p.kind === 'city' ? ('ridge' as const) : p.kind === 'hospital' ? ('plus' as const) : ('pin' as const), stop: { label: nameOf(p), sublabel: p.district, lat: p.lat, lng: p.lng } })),
      ...google.results,
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [local, google.results, lang]
  );

  const chooseResult = async (r: Result) => {
    if (r.stop) return choose(r.stop);
    const s = await google.resolve(r.key);
    if (s) choose(s);
  };

  const choose = (stop: Stop) => {
    if (field === 'save') return setToSave(stop);
    if (field === 'pickup') draft.setPickup(stop);
    else draft.setDropoff(stop);
    const pickup = field === 'pickup' ? stop : draft.pickup;
    const dropoff = field === 'dropoff' ? stop : draft.dropoff;
    if (pickup && dropoff) router.replace('/quote');
    else if (!pickup) router.replace({ pathname: '/search', params: { field: 'pickup' } });
    else router.back();
  };

  if (toSave) {
    return (
      <Screen
        title={t('places.saveAs')}
        footer={
          <Button
            label={t('common.save')}
            fullWidth
            disabled={!label.trim()}
            onPress={async () => {
              const key = label.trim().toLowerCase() === t('places.home').toLowerCase() ? 'home' : `place_${Date.now()}`;
              await saved.save({ ...toSave, key, label: label.trim(), sublabel: toSave.label });
              router.back();
            }}
          />
        }>
        <ListRow icon="pin" title={toSave.label} subtitle={toSave.sublabel} />
        <TextField label={t('places.saveAs')} placeholder={t('places.labelPlaceholder')} value={label} onChangeText={setLabel} autoFocus />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t('places.home')} variant="secondary" size="md" icon="home" onPress={() => setLabel(t('places.home'))} />
          <Button label={t('places.work')} variant="secondary" size="md" icon="pin" onPress={() => setLabel(t('places.work'))} />
        </View>
      </Screen>
    );
  }

  const header = (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={field === 'pickup' ? t('places.pickup') : t('places.dropoff')}
        icon="search"
        placeholder={t('places.searchPlaceholder')}
        value={q}
        onChangeText={setQ}
        autoFocus
        autoCorrect={false}
      />
      {field === 'pickup' && location.status === 'ok' && !q && (
        <ListRow
          icon="locate"
          title={t('places.currentLocation')}
          subtitle={data ? (() => {
            const n = nearestPlace(data.places, location.coords);
            return n ? t('places.nearMe', { place: nameOf(n) }) : undefined;
          })() : undefined}
          onPress={() => choose({ label: t('places.currentLocation'), ...location.coords })}
        />
      )}
      {!q && field !== 'save' && (
        <ListRow icon="pin" title={t('pick.onMap')} onPress={() => router.replace({ pathname: '/pick', params: { field } })} />
      )}
      {field !== 'save' && !q && saved.list.map((p) => <ListRow key={p.key} icon={p.key === 'home' ? 'home' : 'pin'} title={p.label} subtitle={p.sublabel} onPress={() => choose(p)} />)}
    </View>
  );

  return (
    <Screen scroll={false}>
      {error ? (
        <StateView kind="error" title={t('places.loadFailed')} body={t('states.errorBody')} actionLabel={t('common.retry')} onAction={reload} />
      ) : !data ? (
        <View style={{ alignItems: 'center', paddingTop: spacing.xxxl }}>
          <ContourLoader size={64} accessibilityLabel={t('common.loading')} />
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={google.loading ? undefined : <StateView title={t('places.noResults', { q })} />}
          contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.xxl }}
          renderItem={({ item }) => <ListRow icon={item.icon} title={item.title} subtitle={item.subtitle} onPress={() => void chooseResult(item)} />}
        />
      )}
    </Screen>
  );
}
