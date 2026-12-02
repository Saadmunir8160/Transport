import { router } from 'expo-router';
import { DesignGuide } from '@azadmove/ui';

export default function DesignScreen() {
  return <DesignGuide onBack={() => router.back()} />;
}
