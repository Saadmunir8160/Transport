import { describe, expect, it } from 'vitest';
import { formatMinutes, formatPKR, hasArabicScript, isRTL, messages, translate } from './index';

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`]
  );
}

describe('i18n', () => {
  it('Urdu has every English key and no extras', () => {
    expect(keysOf(messages.ur).sort()).toEqual(keysOf(messages.en).sort());
  });

  it('has no empty translations', () => {
    for (const lang of ['en', 'ur'] as const) {
      for (const key of keysOf(messages[lang])) {
        expect(translate(lang, key).trim(), `${lang}:${key}`).not.toBe('');
      }
    }
  });

  it('marks Urdu as right-to-left', () => {
    expect(isRTL('ur')).toBe(true);
    expect(isRTL('en')).toBe(false);
  });

  it('formats rupees for both languages', () => {
    expect(formatPKR(1250, 'en')).toBe('Rs 1,250');
    expect(formatPKR(1250, 'ur')).toBe('1,250 روپے');
  });

  it('falls back to the key when missing', () => {
    expect(translate('en', 'does.not.exist')).toBe('does.not.exist');
  });

  it('fills placeholders in both languages', () => {
    expect(translate('en', 'ride.arrivingIn', { min: '4 min' })).toBe('Arriving in 4 min');
    expect(translate('ur', 'ride.driverLastSeen', { sec: 35 })).toBe('35 سیکنڈ پہلے دیکھا گیا');
  });

  it('keeps placeholders that have no value', () => {
    expect(translate('en', 'ride.arrivingIn')).toBe('Arriving in {min}');
  });

  it('every placeholder in English exists in Urdu', () => {
    for (const key of keysOf(messages.en)) {
      const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(names(translate('ur', key)), key).toEqual(names(translate('en', key)));
    }
  });

  it('detects Urdu script for font selection', () => {
    expect(hasArabicScript('مظفرآباد')).toBe(true);
    expect(hasArabicScript('Muzaffarabad 12')).toBe(false);
  });

  it('formats durations', () => {
    expect(formatMinutes(45, 'en')).toBe('45 min');
    expect(formatMinutes(95, 'en')).toBe('1 h 35 min');
    expect(formatMinutes(120, 'ur')).toBe('2 گھنٹے');
  });
});
