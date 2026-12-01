import { useState } from 'react';
import { Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import type { MessageKey } from '@azadmove/i18n';
import { Screen } from '@azadmove/app-core';
import {
  BottomSheet,
  Button,
  Card,
  Icon,
  Text,
  radius,
  spacing,
  useLocale,
  useTheme,
} from '@azadmove/ui';
import { missingDocs, REQUIRED_DOCS, type DocKind } from '@/driver/logic/rules';
import { ServiceError, type Vehicle } from '@/driver/services';
import { useRegistration } from '@/driver/state/registration';
import { authService, ServiceError as AccountError } from '@/services';
import { setChosenMode } from '@/state/mode';
import { useSession } from '@/state/session';

const LABEL: Record<DocKind, MessageKey> = {
  cnicFront: 'driver.docCnicFront',
  cnicBack: 'driver.docCnicBack',
  licence: 'driver.docLicence',
  vehicleReg: 'driver.docVehicleReg',
  photo: 'driver.docPhoto',
};

const PICK: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.6,
  allowsEditing: false,
  exif: false,
};

/**
 * Step 3 of 3: identity and vehicle documents.
 * Photos are compressed on the phone (quality 0.6) and uploaded to the
 * server's private storage, where a verifier reviews them in the admin centre.
 */
export default function DocumentsStep() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const { draft, patch, reset } = useRegistration();
  const { setSession } = useSession();
  const [picking, setPicking] = useState<DocKind | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const setDoc = (kind: DocKind, uri: string) =>
    patch({ documents: { ...draft.documents, [kind]: uri } });

  const fromCamera = async () => {
    const kind = picking!;
    setPicking(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (!perm?.granted) return setError(t('driver.cameraDenied'));
    const r = await ImagePicker.launchCameraAsync(PICK).catch(() => null);
    if (r && !r.canceled && r.assets[0]) setDoc(kind, r.assets[0].uri);
  };

  const fromGallery = async () => {
    const kind = picking!;
    setPicking(null);
    const r = await ImagePicker.launchImageLibraryAsync(PICK).catch(() => null);
    if (r && !r.canceled && r.assets[0]) setDoc(kind, r.assets[0].uri);
  };

  const submit = async () => {
    const missing = missingDocs(draft.documents);
    if (missing.length) return setError(t('driver.missingDocs', { n: REQUIRED_DOCS.length }));
    setBusy(true);
    setError(undefined);
    try {
      // the account is already verified: this adds the driver profile and opens driver mode
      await setSession(
        await authService.becomeDriver({
          cnic: draft.cnic,
          vehicle: draft.vehicle as Vehicle,
          documents: draft.documents as Record<DocKind, string>,
        })
      );
      await setChosenMode('driver');
      reset();
      router.replace('/drive/status');
    } catch (e) {
      const code = e instanceof ServiceError || e instanceof AccountError ? e.code : '';
      setError(
        code === 'cnic_taken'
          ? t('auth.cnicTaken')
          : code === 'plate_taken'
            ? t('auth.plateTaken')
            : code === 'validation_error' || code === 'invalid_file'
              ? (e as Error).message
              : t('states.errorBody')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={t('driver.documents')}
        footer={
          <Button
            label={t('driver.submit')}
            icon="check"
            fullWidth
            loading={busy}
            onPress={submit}
          />
        }
      >
        <Text color="textMuted">{t('driver.step', { n: 3, total: 3 })}</Text>
        <Text color="textMuted">{t('driver.documentsBody')}</Text>
        {REQUIRED_DOCS.map((kind) => {
          const uri = draft.documents[kind];
          return (
            <Card key={kind} tone={uri ? 'accent' : 'surface'}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View
                  style={{
                    width: 64,
                    height: 48,
                    borderRadius: radius.sm,
                    overflow: 'hidden',
                    backgroundColor: colors.surfaceSunken,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {uri ? (
                    <Image
                      source={{ uri }}
                      style={{ width: 64, height: 48 }}
                      accessibilityIgnoresInvertColors
                    />
                  ) : (
                    <Icon name={kind === 'photo' ? 'user' : 'cash'} color="textMuted" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{t(LABEL[kind])}</Text>
                  {uri && <Icon name="check" size={18} color="accent" />}
                </View>
                <Button
                  label={uri ? t('driver.change') : t('driver.addPhoto')}
                  variant="secondary"
                  size="md"
                  onPress={() => setPicking(kind)}
                />
              </View>
            </Card>
          );
        })}
        {error && (
          <Text color="danger" accessibilityRole="alert">
            {error}
          </Text>
        )}
      </Screen>

      <BottomSheet visible={!!picking} onClose={() => setPicking(null)}>
        {picking && <Text variant="title">{t(LABEL[picking])}</Text>}
        <Button label={t('driver.takePhoto')} icon="plus" fullWidth onPress={fromCamera} />
        <Button
          label={t('driver.chooseGallery')}
          variant="secondary"
          fullWidth
          onPress={fromGallery}
        />
      </BottomSheet>
    </View>
  );
}
