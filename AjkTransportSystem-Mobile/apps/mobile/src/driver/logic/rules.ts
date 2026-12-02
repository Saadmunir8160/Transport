import type { VerificationStatus } from '@azadmove/shared';

export type OnlineBlock = 'not_verified' | 'no_location' | 'inactive' | null;

/**
 * Whether a driver may go online. Unverified drivers must never receive ride
 * offers - this is checked here for a clear message and again on the server
 * (eligibility rules, §15.2), which is the real gate.
 */
export function onlineBlock(input: {
  verification: VerificationStatus;
  active: boolean;
  hasLocation: boolean;
}): OnlineBlock {
  if (!input.active) return 'inactive';
  if (input.verification !== 'approved') return 'not_verified';
  if (!input.hasLocation) return 'no_location';
  return null;
}

/** Trip PIN check: exact 4 digits, ignores accidental spaces. */
export const pinMatches = (entered: string, expected: string) =>
  entered.replace(/\s/g, '') === expected;

export interface EarningsEntry {
  id: string;
  at: number;
  fare: number;
  distanceKm: number;
  from: string;
  to: string;
}

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Week starts on Monday, the usual working week in Pakistan. */
const startOfWeek = (ms: number) => {
  const d = new Date(startOfDay(ms));
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
};

export function summariseEarnings(entries: readonly EarningsEntry[], now: number) {
  const today = entries.filter((e) => e.at >= startOfDay(now));
  const week = entries.filter((e) => e.at >= startOfWeek(now));
  const sum = (list: readonly EarningsEntry[]) => list.reduce((s, e) => s + e.fare, 0);
  return {
    today: { total: sum(today), trips: today.length },
    week: { total: sum(week), trips: week.length },
    all: { total: sum(entries), trips: entries.length },
  };
}

export const REQUIRED_DOCS = ['cnicFront', 'cnicBack', 'licence', 'vehicleReg', 'photo'] as const;
export type DocKind = (typeof REQUIRED_DOCS)[number];

export const missingDocs = (docs: Partial<Record<DocKind, unknown>>) =>
  REQUIRED_DOCS.filter((k) => !docs[k]);
