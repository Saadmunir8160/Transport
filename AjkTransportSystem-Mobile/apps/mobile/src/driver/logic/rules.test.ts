import { describe, expect, it } from 'vitest';
import { missingDocs, onlineBlock, pinMatches, summariseEarnings } from './rules';

describe('going online', () => {
  const ok = { verification: 'approved' as const, active: true, hasLocation: true };

  it('allows a verified, active driver with location', () => {
    expect(onlineBlock(ok)).toBeNull();
  });

  it.each(['pending', 'rejected', 'suspended'] as const)('blocks a %s driver', (verification) => {
    expect(onlineBlock({ ...ok, verification })).toBe('not_verified');
  });

  it('blocks without location and for disabled accounts', () => {
    expect(onlineBlock({ ...ok, hasLocation: false })).toBe('no_location');
    expect(onlineBlock({ ...ok, active: false })).toBe('inactive');
  });
});

describe('trip PIN', () => {
  it('matches exactly, ignoring spaces', () => {
    expect(pinMatches('4821', '4821')).toBe(true);
    expect(pinMatches('48 21', '4821')).toBe(true);
    expect(pinMatches('4812', '4821')).toBe(false);
    expect(pinMatches('', '4821')).toBe(false);
  });
});

describe('earnings summary', () => {
  // Wednesday 2026-11-18 15:00 local time
  const now = new Date(2026, 10, 18, 15, 0).getTime();
  const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime();
  const e = (id: string, ms: number, fare: number) => ({
    id,
    at: ms,
    fare,
    distanceKm: 3,
    from: 'A',
    to: 'B',
  });

  it('splits today, this week (from Monday) and all time', () => {
    const s = summariseEarnings(
      [e('today', at(18, 9), 400), e('monday', at(16, 10), 300), e('last-sunday', at(15, 20), 999)],
      now
    );
    expect(s.today).toEqual({ total: 400, trips: 1 });
    expect(s.week).toEqual({ total: 700, trips: 2 });
    expect(s.all).toEqual({ total: 1699, trips: 3 });
  });
});

describe('documents', () => {
  it('lists what is still missing', () => {
    expect(missingDocs({ cnicFront: 'x', photo: 'y' })).toEqual([
      'cnicBack',
      'licence',
      'vehicleReg',
    ]);
    expect(missingDocs({ cnicFront: 1, cnicBack: 1, licence: 1, vehicleReg: 1, photo: 1 })).toEqual(
      []
    );
  });
});
