import type { Language } from './enums';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Text stored in both languages, e.g. place names. */
export interface Bilingual {
  en: string;
  ur: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    /** field -> message, for form validation errors */
    fields?: Record<string, string>;
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSec: number;
  database: 'connected' | 'disconnected';
  features: FeatureFlags;
}

export interface FeatureFlags {
  /** Intercity booking extension. Off until approved by the supervisor. */
  intercity: boolean;
}

export interface UserPreferences {
  language: Language;
}
