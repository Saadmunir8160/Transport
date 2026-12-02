import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { plateNumber, RIDE_CATEGORIES, type RideCategory } from '@azadmove/shared';
import { Screen } from '@azadmove/app-core';
import {
  Button,
  Icon,
  PressableScale,
  Text,
  TextField,
  radius,
  spacing,
  useLocale,
  useTheme,
  type IconName,
} from '@azadmove/ui';
import { useRegistration } from '@/driver/state/registration';

const ICON: Record<RideCategory, IconName> = {
  bike: 'bike',
  rickshaw: 'rickshaw',
  car: 'car',
  car_ac: 'carAc',
};

/** Step 2 of 3: the vehicle. */
export default function VehicleStep() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const { draft, patch } = useRegistration();
  const [category, setCategory] = useState<RideCategory>(draft.vehicle.category ?? 'car');
  const [make, setMake] = useState(draft.vehicle.make ?? '');
  const [colour, setColour] = useState(draft.vehicle.colour ?? '');
  const [plate, setPlate] = useState(draft.vehicle.plate ?? '');
  const [year, setYear] = useState(draft.vehicle.year ? String(draft.vehicle.year) : '');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const maxYear = new Date().getFullYear() + 1;

  const next = () => {
    const pl = plateNumber.safeParse(plate);
    const y = Number(year);
    const e = {
      make: make.trim().length >= 2 ? undefined : t('driver.makeRequired'),
      colour: colour.trim() ? undefined : t('driver.colourRequired'),
      plate: pl.success ? undefined : t('driver.plateInvalid'),
      year:
        Number.isInteger(y) && y >= 1990 && y <= maxYear
          ? undefined
          : t('driver.yearInvalid', { max: maxYear }),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean) || !pl.success) return;
    patch({
      vehicle: { category, make: make.trim(), colour: colour.trim(), plate: pl.data, year: y },
    });
    router.push('/drive/register/documents');
  };

  return (
    <Screen
      title={t('driver.vehicle')}
      footer={<Button label={t('common.next')} icon="forward" fullWidth onPress={next} />}
    >
      <Text color="textMuted">{t('driver.step', { n: 2, total: 3 })}</Text>
      <Text variant="label" color="textMuted">
        {t('driver.category')}
      </Text>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        accessibilityRole="radiogroup"
      >
        {RIDE_CATEGORIES.map((c) => {
          const on = c === category;
          return (
            <PressableScale
              key={c}
              haptic
              onPress={() => setCategory(c)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(`ride.categories.${c}`)}
              style={{
                width: '47%',
                padding: spacing.md,
                borderRadius: radius.lg,
                borderWidth: 1.5,
                borderColor: on ? colors.accent : colors.border,
                backgroundColor: on ? colors.accentSoft : colors.surface,
                gap: spacing.xs,
              }}
            >
              <Icon name={ICON[c]} size={28} color={on ? 'accent' : 'text'} />
              <Text variant="bodyStrong">{t(`ride.categories.${c}`)}</Text>
            </PressableScale>
          );
        })}
      </View>
      <TextField
        label={t('driver.make')}
        placeholder={t('driver.makePlaceholder')}
        value={make}
        onChangeText={setMake}
        error={errors.make}
      />
      <TextField
        label={t('driver.colour')}
        value={colour}
        onChangeText={setColour}
        error={errors.colour}
      />
      <TextField
        label={t('driver.plate')}
        placeholder={t('driver.platePlaceholder')}
        ltr
        autoCapitalize="characters"
        value={plate}
        onChangeText={setPlate}
        error={errors.plate}
      />
      <TextField
        label={t('driver.year')}
        ltr
        keyboardType="number-pad"
        maxLength={4}
        value={year}
        onChangeText={setYear}
        error={errors.year}
      />
    </Screen>
  );
}
