import { describe, expect, it } from 'vitest';
import { BETHLEHEM, BRINGERS, bringerRoute, JEZISEK_SHIFT_MINUTES } from './bringer.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc } from '../route/times.ts';
import { getJourneyState } from '../journey/state.ts';
import { travelledPath } from '../journey/path.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const Y = 2026;
const SIX_HOURS = 6 * 3_600_000;
// Land on every leg, so in-flight gifts are dropped throughout (specs/007).
const route = parseRoute(
  buildRouteFixture({
    landSpans: (legs) => Array.from({ length: legs }, () => [[0.2, 0.6]]),
    flightGifts: 50_000,
  }),
);
const jezisek = bringerRoute(route, 'jezisek');
const last = route.stops.length - 1;

describe('bringerRoute', () => {
  it('lists both gift-bringers, Santa first', () => {
    expect(BRINGERS).toEqual(['santa', 'jezisek']);
  });

  it("returns Santa's route itself", () => {
    expect(bringerRoute(route, 'santa')).toBe(route);
  });

  it('derives a frozen, memoised route for Ježíšek', () => {
    expect(bringerRoute(route, 'jezisek')).toBe(jezisek);
    expect(Object.isFrozen(jezisek)).toBe(true);
    expect(Object.isFrozen(jezisek.home)).toBe(true);
    expect(Object.isFrozen(jezisek.landSpans)).toBe(true);
  });

  it('starts from Bethlehem, 6 hours earlier, with the same stops and gifts', () => {
    expect(BETHLEHEM).toEqual({ lat: 31.7054, lon: 35.2024 });
    expect(jezisek.home).toEqual(BETHLEHEM);
    expect(JEZISEK_SHIFT_MINUTES).toBe(360);
    expect(jezisek.scheduleShiftMinutes).toBe(360);
    expect(jezisek.stops).toBe(route.stops);
    expect(jezisek.worldPopulation).toBe(route.worldPopulation);
    expect(jezisek.dwellSeconds).toBe(route.dwellSeconds);
    expect(jezisek.returnFlightSeconds).toBe(route.returnFlightSeconds);
  });

  it('drops no gifts on the flights from and back to Bethlehem', () => {
    expect(jezisek.landSpans).toHaveLength(route.landSpans.length);
    expect(jezisek.landSpans[0]).toEqual([]);
    expect(jezisek.landSpans.at(-1)).toEqual([]);
    expect(jezisek.landSpans.slice(1, -1)).toEqual(route.landSpans.slice(1, -1));
  });

  it("keeps Santa's schedule 6 hours earlier", () => {
    expect(departureUtc(jezisek, Y)).toBe(departureUtc(route, Y) - SIX_HOURS);
    expect(returnUtc(jezisek, Y)).toBe(returnUtc(route, Y) - SIX_HOURS);
    for (const i of [0, 1, 100, last]) {
      expect(arrivalUtc(jezisek, Y, i)).toBe(arrivalUtc(route, Y, i) - SIX_HOURS);
    }
  });
});

describe("Ježíšek's journey", () => {
  const state = (t: number) => getJourneyState(jezisek, Y, t);

  it('waits in Bethlehem and comes back there with every gift', () => {
    const before = state(departureUtc(jezisek, Y) - 1);
    expect(before.phase).toBe('pre-departure');
    expect(before.position.lat).toBeCloseTo(BETHLEHEM.lat, 6);
    expect(before.position.lon).toBeCloseTo(BETHLEHEM.lon, 6);
    const after = state(returnUtc(jezisek, Y));
    expect(after.phase).toBe('returned');
    expect(after.position.lat).toBeCloseTo(BETHLEHEM.lat, 6);
    expect(after.position.lon).toBeCloseTo(BETHLEHEM.lon, 6);
    expect(after.giftsDelivered).toBe(route.worldPopulation.count);
  });

  it('is where Santa is 6 hours later, from the first arrival to the last take-off', () => {
    const from = arrivalUtc(jezisek, Y, 0);
    const to = departFromStopUtc(jezisek, Y, last);
    for (let k = 0; k <= 400; k++) {
      const t = from + ((to - from) * k) / 400;
      const j = state(t);
      const s = getJourneyState(route, Y, t + SIX_HOURS);
      expect(j.phase).toBe(s.phase);
      expect(j.lastStopIndex).toBe(s.lastStopIndex);
      expect(j.nextStopIndex).toBe(s.nextStopIndex);
      expect(j.nextArrivalUtc).toBe((s.nextArrivalUtc as number) - SIX_HOURS);
      // Leg 1 starts with a turn out of the (different) first leg; from leg 2 on the paths match.
      if (j.stopsVisited >= 2) {
        expect(j.position.lat).toBeCloseTo(s.position.lat, 6);
        expect(j.position.lon).toBeCloseTo(s.position.lon, 6);
      }
    }
  });

  it('never takes gifts back over the night', () => {
    const from = departureUtc(jezisek, Y) - 1000;
    const to = returnUtc(jezisek, Y) + 1000;
    let previous = 0;
    for (let k = 0; k <= 2000; k++) {
      const gifts = state(from + ((to - from) * k) / 2000).giftsDelivered;
      expect(gifts).toBeGreaterThanOrEqual(previous);
      previous = gifts;
    }
    expect(previous).toBe(route.worldPopulation.count);
  });

  it('draws the flown path from Bethlehem', () => {
    const path = travelledPath(jezisek, Y, arrivalUtc(jezisek, Y, 3) + 1000);
    expect(path[0]?.[1]).toBeCloseTo(BETHLEHEM.lat, 6);
    expect((((path[0]?.[0] ?? 0) % 360) + 360) % 360).toBeCloseTo(BETHLEHEM.lon, 6);
  });
});
