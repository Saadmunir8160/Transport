import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet, Button, PressableScale, StatusPill, Text, TextField, spacing, useLocale } from '@azadmove/ui';
import type { SessionClient } from './session/client';
import { prefs } from './storage';

/**
 * Restores the server address saved on this phone (if any) before the app
 * signs in, so an APK built for one Wi-Fi network keeps working on another.
 */
export async function loadSavedServer(client: SessionClient, storageKey: string) {
  const saved = await prefs.get<string | null>(storageKey, null).catch(() => null);
  if (saved) client.setBaseUrl(saved);
}

const valid = (u: string) => /^https?:\/\/[^\s/]+(:\d+)?\/?$/i.test(u.trim());

/**
 * "Server: http://192.168.1.20:5000 · Change" - for demos and testing the APK
 * against the computer that runs the AZAD MOVE server. Tests the address
 * (GET /api/health) before saving it.
 */
export function ServerAddress({ client, storageKey }: { client: SessionClient; storageKey: string }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(client.baseUrl());
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'fail' | 'invalid'>('idle');
  const [current, setCurrent] = useState(client.baseUrl());

  const test = async (url: string) => {
    if (!valid(url)) {
      setState('invalid');
      return false;
    }
    setState('testing');
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 6000);
      const res = await fetch(`${url.trim().replace(/\/$/, '')}/api/health`, { signal: ctl.signal });
      clearTimeout(timer);
      const ok = res.ok;
      setState(ok ? 'ok' : 'fail');
      return ok;
    } catch {
      setState('fail');
      return false;
    }
  };

  const save = async () => {
    if (!(await test(value))) return;
    client.setBaseUrl(value);
    await prefs.set(storageKey, client.baseUrl());
    setCurrent(client.baseUrl());
    setOpen(false);
  };

  return (
    <>
      <PressableScale onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('server.title')} style={{ alignSelf: 'center', paddingVertical: spacing.sm }}>
        <Text variant="caption" color="textMuted" align="center" style={{ writingDirection: 'ltr' }}>
          {t('server.short', { url: current.replace(/^https?:\/\//, '') })}
        </Text>
      </PressableScale>
      <BottomSheet visible={open} onClose={() => setOpen(false)} accessibilityLabel={t('server.title')}>
        <Text variant="title">{t('server.title')}</Text>
        <Text color="textMuted">{t('server.hint')}</Text>
        <TextField
          label={t('server.title')}
          value={value}
          onChangeText={(v) => {
            setValue(v);
            setState('idle');
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          ltr
          error={state === 'invalid' ? t('server.invalid') : undefined}
        />
        <View style={{ minHeight: 24 }}>
          {state === 'ok' && <StatusPill tone="success" icon="check" label={t('server.ok')} />}
          {state === 'fail' && <StatusPill tone="danger" icon="wifiOff" label={t('server.fail')} />}
        </View>
        <Button label={t('server.test')} variant="secondary" fullWidth loading={state === 'testing'} onPress={() => void test(value)} />
        <Button label={t('common.save')} fullWidth onPress={() => void save()} />
      </BottomSheet>
    </>
  );
}
