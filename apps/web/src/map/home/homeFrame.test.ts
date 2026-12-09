import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bringerRoute, departureUtc, getJourneyState, parseRoute } from '@santa/core';
import { describe, expect, it } from 'vitest';
import { homeFrame } from './homeFrame.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ) as unknown,
);

describe('homeFrame (specs/014 research R9)', () => {
  it.each([
    ['santa', 90, 0],
    ['jezisek', 31.705, 35.202],
  ] as const)("is %s's home, facing the first flight", (bringer, lat, lng) => {
    const r = bringerRoute(route, bringer);
    for (const year of [2026, 2027]) {
      const dep = departureUtc(r, year);
      const frame = homeFrame(r, dep);
      expect(frame.lat).toBeCloseTo(lat, 2);
      if (bringer === 'jezisek') expect(frame.lng).toBeCloseTo(lng, 2);
      // The flight pose at departure: no jump in heading when the team takes off.
      const atDeparture = getJourneyState(r, year, dep);
      expect(frame.headingDeg).toBeCloseTo(atDeparture.headingDeg, 6);
      expect(Number.isFinite(frame.headingDeg)).toBe(true);
    }
  });
});
