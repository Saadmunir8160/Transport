import { en, type Messages } from './locales/en';
import { ur } from './locales/ur';

export type Language = 'en' | 'ur';
export type { Messages };

export const messages: Record<Language, Messages> = { en, ur };

export const isRTL = (lang: Language): boolean => lang === 'ur';

/** Every valid dotted key, e.g. "common.continue". Typos fail to compile. */
type Join<K extends string, P extends string> = `${K}.${P}`;
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : Join<K, Paths<T[K]>>;
}[keyof T & string];
export type MessageKey = Paths<Messages>;

export type TranslateParams = Record<string, string | number>;

/**
 * Fares are shown with Western digits in both languages - that is what fare
 * boards, receipts and phone numbers in Pakistan use.
 */
export function formatNumber(n: number, maxFraction = 0): string {
  return new Intl.NumberFormat('en-PK', { maximumFractionDigits: maxFraction }).format(n);
}

export function formatPKR(amount: number, lang: Language): string {
  const n = formatNumber(amount);
  return lang === 'ur' ? `${n} روپے` : `Rs ${n}`;
}

export function formatDistanceKm(km: number, lang: Language): string {
  const n = km < 10 ? km.toFixed(1) : Math.round(km).toString();
  return lang === 'ur' ? `${n} کلومیٹر` : `${n} km`;
}

export function formatMinutes(min: number, lang: Language): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return lang === 'ur' ? `${m} منٹ` : `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (lang === 'ur') return rest ? `${h} گھنٹے ${rest} منٹ` : `${h} گھنٹے`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** Resolves a dotted key and fills {placeholders}. Returns the key if missing. */
export function translate(lang: Language, key: string, params?: TranslateParams): string {
  let node: unknown = messages[lang];
  for (const part of key.split('.')) {
    if (node && typeof node === 'object' && part in node) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  if (typeof node !== 'string') return key;
  if (!params) return node;
  return node.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match
  );
}

const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

/** true if the text contains Urdu/Arabic letters - used to pick the font. */
export const hasArabicScript = (text: string): boolean => ARABIC_SCRIPT.test(text);
