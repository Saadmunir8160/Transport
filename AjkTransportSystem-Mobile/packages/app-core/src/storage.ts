import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Two kinds of local storage:
 *  - `prefs`: non-sensitive data (language, saved places, cached history) in AsyncStorage
 *  - `secure`: session tokens, in the Android Keystore via expo-secure-store
 */
export const prefs = {
  async get<T>(key: string, fallback: T): Promise<T> {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },
};

// The apps ship for Android only, where this is the Keystore. The browser
// fallback exists solely so the UI can be reviewed in a dev web preview.
const keystore = Platform.OS !== 'web';

export const secure = {
  get: (key: string) => (keystore ? SecureStore.getItemAsync(key) : AsyncStorage.getItem(key)),
  set: (key: string, value: string) => (keystore ? SecureStore.setItemAsync(key, value) : AsyncStorage.setItem(key, value)),
  remove: (key: string) => (keystore ? SecureStore.deleteItemAsync(key) : AsyncStorage.removeItem(key)),
};
