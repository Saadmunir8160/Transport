import { describe, expect, it } from 'vitest';
import { estimateFare, PREVIEW_RATES, roundFare } from './fare';
import { canMove, gpsFreshness, isActive, screenFor } from './rideStatus';
import { makePin, pathLengthKm, pointAlong } from './path';

describe('fare estimate', () => {
  it('applies base + per km + per minute and rounds to 10 rupees', () => {
    const f = estimateFare(PREVIEW_RATES.car, 10, 20, true);
    // 150 + 550 + 100 = 800
    expect(f.total).toBe(800);
    expect(f.distancePart).toBe(550);
    expect(f.timePart).toBe(100);
    expect(f.minimumApplied).toBe(false);
  });

  it('never goes below the minimum fare', () => {
    const f = estimateFare(PREVIEW_RATES.car, 0.5, 2, true);
    expect(f.minimumApplied).toBe(true);
    expect(f.total).toBe(PREVIEW_RATES.car.minimumFare);
  });

  it('rounds half up to the nearest 10', () => {
    expect(roundFare(1234)).toBe(1230);
    expect(roundFare(1235)).toBe(1240);
  });

  it('marks preview rates', () => {
    expect(estimateFare(PREVIEW_RATES.bike, 5, 10, true).preview).toBe(true);
  });
});

describe('ride status rules', () => {
  it('allows the normal lifecycle', () => {
    expect(canMove('searching', 'accepted')).toBe(true);
    expect(canMove('accepted', 'arrived')).toBe(true);
    expect(canMove('arrived', 'in_progress')).toBe(true);
    expect(canMove('in_progress', 'completed')).toBe(true);
  });

  it('rejects late or duplicated messages that would move a ride backwards', () => {
    expect(canMove('in_progress', 'arrived')).toBe(false);
    expect(canMove('completed', 'in_progress')).toBe(false);
    expect(canMove('cancelled', 'accepted')).toBe(false);
  });

  it('cannot cancel once the trip has started', () => {
    expect(canMove('in_progress', 'cancelled')).toBe(false);
  });

  it('maps statuses to screens', () => {
    expect(screenFor('searching')).toBe('finding');
    expect(screenFor('arrived')).toBe('trip');
    expect(screenFor('completed')).toBe('complete');
    expect(screenFor('no_driver')).toBe('home');
    expect(isActive('in_progress')).toBe(true);
    expect(isActive('cancelled')).toBe(false);
  });

  it('classifies GPS freshness (never show an old point as live)', () => {
    const now = 1_000_000;
    expect(gpsFreshness(now - 5_000, now)).toBe('live');
    expect(gpsFreshness(now - 35_000, now)).toBe('stale');
    expect(gpsFreshness(now - 200_000, now)).toBe('lost');
    expect(gpsFreshness(undefined, now)).toBe('lost');
  });
});

describe('path helpers', () => {
  const path = [
    { lat: 33, lng: 73 },
    { lat: 33.01, lng: 73 },
    { lat: 33.01, lng: 73.01 },
  ];

  it('measures a polyline', () => {
    expect(pathLengthKm(path)).toBeCloseTo(1.112 + 0.931, 1);
  });

  it('interpolates along the path with a heading', () => {
    const start = pointAlong(path, 0);
    expect(start).toMatchObject({ lat: 33, lng: 73 });
    expect(start.heading).toBeCloseTo(0, 0); // north
    const end = pointAlong(path, 1);
    expect(end.lat).toBeCloseTo(33.01, 6);
    expect(end.lng).toBeCloseTo(73.01, 6);
    const mid = pointAlong(path, 0.25);
    expect(mid.lng).toBe(73);
    expect(mid.lat).toBeGreaterThan(33);
  });

  it('makes 4-digit PINs that never start with 0', () => {
    for (let i = 0; i < 200; i++) expect(makePin()).toMatch(/^[1-9]\d{3}$/);
  });
});
