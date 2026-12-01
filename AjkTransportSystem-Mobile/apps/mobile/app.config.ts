/// <reference types="node" />
// (this file runs in Node at build time, not in the app)
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Adds build-time settings on top of app.json.
 *
 * - Maps: MapLibre with OpenFreeMap's OpenStreetMap tiles - no key needed.
 * - Server: EXPO_PUBLIC_API_URL (the AJK Transport API's mobile base, e.g.
 *   https://<api host>/m), read in src/lib/api.ts.
 * - AZAD_RELEASE=1: the production APK talks to an HTTPS server only (no
 *   cleartext http); development builds keep cleartext for a PC on the Wi-Fi.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // the shipped app is Android-only; `npm run web` adds a browser build for local testing
  const platforms = process.env.AZAD_WEB_PREVIEW === '1' ? [...(config.platforms ?? []), 'web' as const] : config.platforms;
  const release = process.env.AZAD_RELEASE === '1';
  type Plugin = NonNullable<ExpoConfig['plugins']>[number];
  const plugins = (config.plugins ?? []).map((p): Plugin =>
    Array.isArray(p) && p[0] === 'expo-build-properties'
      ? [p[0], { ...p[1], android: { ...p[1]?.android, usesCleartextTraffic: !release } }]
      : p
  );
  return {
    ...(config as ExpoConfig),
    platforms,
    plugins: [
      ...plugins,
      // EAS Build signs with credentials.json itself; the local Gradle signing hook is for local builds only
      ...(process.env.EAS_BUILD === 'true' ? [] : ['./plugins/withReleaseSigning']),
      './plugins/withShortNativeBuildDir',
      '@maplibre/maplibre-react-native',
    ],
  };
};
