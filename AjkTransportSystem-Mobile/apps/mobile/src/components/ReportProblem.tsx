import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { MessageKey } from '@azadmove/i18n';
import { BottomSheet, Button, PressableScale, StatusPill, Text, TextField, radius, spacing, useLocale, useTheme } from '@azadmove/ui';
import { api } from '@/lib/api';

const CATEGORIES = ['driver_behaviour', 'safety', 'fare', 'route', 'vehicle', 'lost_item', 'other'] as const;
type Category = (typeof CATEGORIES)[number];

/**
 * "Report a problem" for one of the passenger's own rides. The report goes
 * to the operations team in the admin centre; the answer arrives as a
 * notification.
 */
export function ReportProblem({ rideId }: { rideId: string }) {
  const { t } = useLocale();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>('other');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error' | 'short'>('idle');

  const send = async () => {
    if (message.trim().length < 5) return setState('short');
    setState('sending');
    try {
      await api.post(`/api/rides/${rideId}/complaint`, { category, message: message.trim() });
      setState('sent');
      setMessage('');
    } catch {
      setState('error');
    }
  };

  return (
    <>
      {state === 'sent' ? (
        <StatusPill tone="success" icon="check" label={t('complaint.sent')} />
      ) : (
        <Button label={t('complaint.report')} icon="alert" variant="secondary" fullWidth onPress={() => setOpen(true)} />
      )}
      <BottomSheet visible={open && state !== 'sent'} onClose={() => setOpen(false)} accessibilityLabel={t('complaint.title')}>
        <Text variant="title">{t('complaint.title')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          {CATEGORIES.map((c) => {
            const on = c === category;
            return (
              <PressableScale
                key={c}
                onPress={() => setCategory(c)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.chip, { backgroundColor: on ? colors.primary : colors.surfaceSunken, borderColor: on ? colors.primary : colors.border }]}>
                <Text variant="label" style={{ color: on ? colors.textOnPrimary : colors.text }}>
                  {t(`complaint.${c}` as MessageKey)}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
        <TextField
          label={t('complaint.describe')}
          value={message}
          onChangeText={(v) => {
            setMessage(v);
            if (state === 'short') setState('idle');
          }}
          multiline
          maxLength={1000}
          error={state === 'short' ? t('complaint.tooShort') : undefined}
        />
        {state === 'error' && <StatusPill tone="danger" icon="alert" label={t('states.errorBody')} />}
        <Button label={t('complaint.send')} fullWidth loading={state === 'sending'} onPress={send} />
        <Button label={t('common.cancel')} variant="quiet" fullWidth onPress={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
});
