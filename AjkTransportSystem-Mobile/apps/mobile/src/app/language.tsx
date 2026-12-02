import { router } from 'expo-router';
import { LanguageChooser } from '@azadmove/app-core';

export default function LanguageScreen() {
  return <LanguageChooser onContinue={() => router.replace('/intro')} />;
}
