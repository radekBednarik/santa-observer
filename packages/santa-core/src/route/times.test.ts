import { describe, expect, it } from 'vitest';
import { parseRoute } from './parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc, seasonYear } from './times.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const route = parseRoute(buildRouteFixture());
const iso = (t: number) => new Date(t).toISOString();
const indexOfOffset = (offset: number) => {
  const index = route.stops.findIndex((s) => s.utcOffsetMinutes === offset);
  if (index < 0) throw new Error(`fixture has no stop at offset ${String(offset)}`);
  return index;
};

describe('derived times', () => {
  it('departs at midnight UTC+14, i.e. 24 Dec 10:00 UTC', () => {
    expect(iso(departureUtc(route, 2026))).toBe('2026-12-24T10:00:00.000Z');
  });

  it.each([
    [840, '2026-12-24T10:00:00.000Z'],
    [345, '2026-12-24T18:15:00.000Z'],
    [-570, '2026-12-25T09:30:00.000Z'],
    [-660, '2026-12-25T11:00:00.000Z'],
  ])('arrives at local midnight plus arrivalOffsetSeconds for offset %i', (offset, midnight) => {
    const index = indexOfOffset(offset);
    const stop = route.stops[index]!;
    expect(arrivalUtc(route, 2026, index)).toBe(
      Date.parse(midnight) + stop.arrivalOffsetSeconds * 1000,
    );
    expect(arrivalUtc(route, 2026, index)).toBe(
      Date.UTC(2026, 11, 25) - offset * 60_000 + stop.arrivalOffsetSeconds * 1000,
    );
  });

  it('leaves a stop dwellSeconds after arriving', () => {
    expect(departFromStopUtc(route, 2026, 5)).toBe(
      arrivalUtc(route, 2026, 5) + route.dwellSeconds * 1000,
    );
  });

  it('returns home returnFlightSeconds after leaving the last stop', () => {
    const last = route.stops.length - 1;
    expect(returnUtc(route, 2026)).toBe(
      departFromStopUtc(route, 2026, last) + route.returnFlightSeconds * 1000,
    );
  });

  it('shifts all times by exactly one calendar year between seasons', () => {
    expect(departureUtc(route, 2027) - departureUtc(route, 2026)).toBe(365 * 86_400_000);
    // 2028 is a leap year: 25 Dec 2028 is 366 days after 25 Dec 2027.
    expect(departureUtc(route, 2028) - departureUtc(route, 2027)).toBe(366 * 86_400_000);
  });

  it('throws for a stop index outside the route', () => {
    expect(() => arrivalUtc(route, 2026, -1)).toThrow(RangeError);
    expect(() => arrivalUtc(route, 2026, route.stops.length)).toThrow(RangeError);
  });
});

describe('seasonYear', () => {
  it.each([
    ['2027-01-01T00:00:00.000Z', 2027],
    ['2026-12-31T23:59:59.999Z', 2026],
    ['2026-12-24T10:00:00.000Z', 2026],
    ['2026-06-15T12:00:00.000Z', 2026],
  ])('at %s is %i', (instant, year) => {
    expect(seasonYear(Date.parse(instant))).toBe(year);
  });
});
