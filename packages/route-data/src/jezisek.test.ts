// Ježíšek on the committed route (specs/012 US2): evening visits, a whole night inside one season.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  bringerRoute,
  departureUtc,
  getJourneyState,
  parseRoute,
  returnUtc,
  seasonYear,
} from '@santa/core';

const route = parseRoute(
  JSON.parse(readFileSync(new URL('../data/route.json', import.meta.url), 'utf8')) as unknown,
);
const jezisek = bringerRoute(route, 'jezisek');

describe.each([2026, 2027])("Ježíšek's night on the committed route (%i)", (year) => {
  it('reaches every stop on 24 December between 18:00 and 19:00 local, 6 h before Santa', () => {
    route.stops.forEach((stop, i) => {
      const arrival = arrivalUtc(jezisek, year, i);
      expect(arrival).toBe(arrivalUtc(route, year, i) - 6 * 3_600_000);
      const local = new Date(arrival + stop.utcOffsetMinutes * 60_000);
      expect(local.getUTCDate()).toBe(24);
      expect(local.getUTCHours()).toBe(18);
    });
  });

  it('departs and returns within the same season year', () => {
    expect(seasonYear(departureUtc(jezisek, year))).toBe(year);
    expect(seasonYear(returnUtc(jezisek, year))).toBe(year);
  });

  it('ends the night with every gift delivered', () => {
    const end = getJourneyState(jezisek, year, returnUtc(jezisek, year));
    expect(end.phase).toBe('returned');
    expect(end.giftsDelivered).toBe(route.worldPopulation.count);
  });
});
