import { describe, expect, it } from 'vitest';
import { remainingStopIndices, travelledPath, travelledPathParts } from './path.ts';
import { getJourneyState } from './state.ts';
import { legGeometries } from './leg.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc } from '../route/times.ts';
import { greatCircleDistanceKm, interpolateGreatCircle, type LngLat } from '../geo/geo.ts';
import { buildRefreshmentFixture, buildRouteFixture } from '../test-utils/route-fixture.ts';
import { refreshmentTimes } from '../refreshment/times.ts';

const Y = 2026;
const route = parseRoute(buildRouteFixture());
const n = route.stops.length;
const departure = departureUtc(route, Y);
const finish = returnUtc(route, Y);

const norm = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
/** Same place, ignoring longitude wrapping (unwrapped paths may exceed ±180). */
function samePlace([lon, lat]: LngLat, p: { lat: number; lon: number }): boolean {
  if (Math.abs(lat - p.lat) >= 1e-9) return false;
  // Longitude is meaningless at a pole.
  return Math.abs(p.lat) === 90 || Math.abs(norm(lon) - norm(p.lon)) < 1e-9;
}

const toPoint = ([lon, lat]: LngLat) => ({ lat, lon: norm(lon) });

/** Every stop in `0..upTo` appears in the path, in visit order. */
function expectStopsInOrder(path: LngLat[], upTo: number): void {
  let cursor = 0;
  for (let i = 0; i <= upTo; i++) {
    const found = path.findIndex((point, k) => k >= cursor && samePlace(point, route.stops[i]!));
    expect(found, `stop ${String(i)} in order`).toBeGreaterThanOrEqual(cursor);
    cursor = found;
  }
}

describe('travelledPath', () => {
  it('is just home before departure', () => {
    expect(travelledPath(route, Y, departure - 1)).toEqual([[route.home.lon, route.home.lat]]);
  });

  it('starts at home, visits stops in order and ends at the current position', () => {
    const t = (departFromStopUtc(route, Y, 120) + arrivalUtc(route, Y, 121)) / 2;
    const path = travelledPath(route, Y, t);
    const state = getJourneyState(route, Y, t);

    expect(samePlace(path[0]!, route.home)).toBe(true);
    expect(samePlace(path.at(-1)!, state.position)).toBe(true);

    expectStopsInOrder(path, 120);
    // The next stop is not part of the travelled path yet.
    expect(path.some((point) => samePlace(point, route.stops[121]!))).toBe(false);
  });

  it('ends at the stop while Santa is there', () => {
    const path = travelledPath(route, Y, arrivalUtc(route, Y, 10));
    expect(samePlace(path.at(-1)!, route.stops[10]!)).toBe(true);
  });

  it('uses unwrapped longitudes (no step larger than 180°) across the whole journey', () => {
    const path = travelledPath(route, Y, finish);
    for (let i = 1; i < path.length; i++) {
      expect(Math.abs(path[i]![0] - path[i - 1]![0])).toBeLessThanOrEqual(180);
    }
    // The fixture crosses the antimeridian, so some longitudes must leave -180..180.
    expect(path.some(([lon]) => Math.abs(lon) > 180)).toBe(true);
  });

  it('is densified for drawing: consecutive points at most 100 km apart', () => {
    const path = travelledPath(route, Y, finish);
    for (let i = 1; i < path.length; i++) {
      expect(greatCircleDistanceKm(toPoint(path[i - 1]!), toPoint(path[i]!))).toBeLessThanOrEqual(
        100.001,
      );
    }
  });

  it('follows the great circle on the long polar first leg', () => {
    const path = travelledPath(route, Y, arrivalUtc(route, Y, 0));
    const mid = interpolateGreatCircle(route.home, route.stops[0]!, 0.5);
    const nearest = Math.min(...path.map((p) => greatCircleDistanceKm(toPoint(p), mid)));
    expect(nearest).toBeLessThan(60);
  });

  it('includes every stop and ends at the current position on the flight home', () => {
    const t = (departFromStopUtc(route, Y, n - 1) + finish) / 2;
    const path = travelledPath(route, Y, t);
    expectStopsInOrder(path, n - 1);
    expect(samePlace(path.at(-1)!, getJourneyState(route, Y, t).position)).toBe(true);
  });

  it('has no duplicated point exactly at departure', () => {
    expect(travelledPath(route, Y, departure)).toEqual([[route.home.lon, route.home.lat]]);
  });

  it('starts and ends at the pole on the meridian of the adjacent leg (no sideways spur)', () => {
    const path = travelledPath(route, Y, finish);
    expect(path[0]![1]).toBe(90);
    expect(path[0]![0]).toBe(path[1]![0]);
    expect(path.at(-1)![1]).toBe(90);
    expect(path.at(-1)![0]).toBe(path.at(-2)![0]);
  });

  it('ends back at home once Santa has returned', () => {
    const path = travelledPath(route, Y, finish + 1000);
    expectStopsInOrder(path, n - 1);
    expect(samePlace(path.at(-1)!, route.home)).toBe(true);
  });
});

describe('remainingStopIndices', () => {
  const all = Array.from({ length: n }, (_, i) => i);

  it('returns every stop before departure', () => {
    expect(remainingStopIndices(getJourneyState(route, Y, departure - 1), route)).toEqual(all);
  });

  it('returns only stops not yet visited (a stop is visited from its arrival instant)', () => {
    const state = getJourneyState(route, Y, arrivalUtc(route, Y, 50));
    expect(remainingStopIndices(state, route)).toEqual(all.slice(51));
  });

  it('excludes the current stop during its dwell and while flying to the next one', () => {
    const atStop = getJourneyState(route, Y, arrivalUtc(route, Y, 50) + 5_000);
    expect(remainingStopIndices(atStop, route)).toEqual(all.slice(51));
    const midLeg = (departFromStopUtc(route, Y, 50) + arrivalUtc(route, Y, 51)) / 2;
    expect(remainingStopIndices(getJourneyState(route, Y, midLeg), route)).toEqual(all.slice(51));
  });

  it('returns nothing on the flight home', () => {
    const t = (departFromStopUtc(route, Y, n - 1) + finish) / 2;
    expect(remainingStopIndices(getJourneyState(route, Y, t), route)).toEqual([]);
  });

  it('returns nothing once Santa has returned', () => {
    expect(remainingStopIndices(getJourneyState(route, Y, finish), route)).toEqual([]);
  });
});

describe('travelledPath detail (performance, T074)', () => {
  it('draws coarser steps on request, still through every visited stop and Santa', () => {
    const now = arrivalUtc(route, Y, 120) + 30_000;
    const fine = travelledPath(route, Y, now);
    const coarse = travelledPath(route, Y, now, { stepKm: 300 });
    expect(coarse.length).toBeLessThan(fine.length / 2);
    expectStopsInOrder(coarse, 120);
    expect(coarse.at(-1)).toEqual(fine.at(-1));
    for (let i = 1; i < coarse.length; i++) {
      const km = greatCircleDistanceKm(toPoint(coarse[i - 1]!), toPoint(coarse[i]!));
      expect(km).toBeLessThanOrEqual(300 + 1e-6);
    }
  });

  it('defaults to 100 km steps', () => {
    const now = returnUtc(route, Y);
    expect(travelledPath(route, Y, now, { stepKm: 100 })).toEqual(travelledPath(route, Y, now));
  });
});

describe('travelledPath departure arcs (specs/006)', () => {
  const legs = legGeometries(route);
  const k = legs.findIndex((leg, i) => i > 1 && leg.arc !== null && leg.arc.turnRad > 0.5);
  const from = route.stops[k - 1]!;
  const takeOff = departFromStopUtc(route, Y, k - 1);
  const flight = arrivalUtc(route, Y, k) - takeOff;

  it('follows the arc Santa flies and ends exactly at Santa mid-arc', () => {
    const t = takeOff + (flight * legs[k]!.arcKm) / legs[k]!.totalKm / 2;
    const path = travelledPath(route, Y, t);
    expect(samePlace(path.at(-1)!, getJourneyState(route, Y, t).position)).toBe(true);
    // Every point after the stop lies on the turning circle (within its radius of the centre).
    const after = path.slice(path.findIndex((p) => samePlace(p, from)) + 1);
    expect(after.length).toBeGreaterThan(1);
    for (const p of after) {
      expect(
        Math.abs(greatCircleDistanceKm(toPoint(p), legs[k]!.arc!.center) - legs[k]!.arc!.radiusKm),
      ).toBeLessThan(1e-6);
    }
  });

  it('draws the whole leg through the arc once the next stop is reached', () => {
    const path = travelledPath(route, Y, arrivalUtc(route, Y, k));
    const start = path.findIndex((p) => samePlace(p, from));
    const exit = legs[k]!.straightFrom;
    expect(path.slice(start).some((p) => samePlace(p, exit))).toBe(true);
  });
});

describe('travelledPath with a pit stop (specs/016)', () => {
  const fx = buildRefreshmentFixture();
  const withPit = parseRoute(fx.route);
  const [pit] = refreshmentTimes(withPit, 2026);

  it('ends at the gift-bringer before, during and after the pit stop', () => {
    for (const t of [pit!.startUtc - 30_000, pit!.startUtc + 60_000, pit!.endUtc + 30_000]) {
      const end = travelledPath(withPit, 2026, t, { stepKm: 10 }).at(-1)!;
      const { position } = getJourneyState(withPit, 2026, t);
      expect(end[1]).toBeCloseTo(position.lat, 6);
      expect(((end[0] - position.lon + 540) % 360) - 180).toBeCloseTo(0, 6);
    }
  });
});

describe('travelledPathParts (specs/019 research R5)', () => {
  /**
   * Instants over the whole night: before departure, about 40 legs spread over it (in flight and
   * at their stops, the last leg included), the flight home and after return. Every leg would
   * make two full paths per instant over a thousand times: too slow for CI.
   */
  const instants = (() => {
    const list = [departure - 60_000, departure, finish, finish + 60_000];
    const every = Math.max(1, Math.ceil(n / 40));
    for (let i = 0; i < n; i++) {
      if (i % every !== 0 && i !== n - 1) continue;
      list.push(arrivalUtc(route, Y, i), departFromStopUtc(route, Y, i));
      if (i + 1 < n) list.push((departFromStopUtc(route, Y, i) + arrivalUtc(route, Y, i + 1)) / 2);
    }
    list.push((departFromStopUtc(route, Y, n - 1) + finish) / 2);
    return list;
  })();

  it.each([undefined, 300])(
    'joins into exactly the travelled path at every moment of the night (step %s km)',
    (stepKm) => {
      const options = stepKm === undefined ? {} : { stepKm };
      for (const t of instants) {
        const { flown, head } = travelledPathParts(route, Y, t, options);
        // As text: comparing thousands of points one by one is slow enough to time out on CI.
        const joined = JSON.stringify([...flown, ...head.slice(1)]);
        const whole = JSON.stringify(travelledPath(route, Y, t, options));
        expect(joined === whole, `at ${new Date(t).toISOString()}`).toBe(true);
      }
    },
  );

  it('starts the current leg where the flown legs end', () => {
    for (const t of instants) {
      const { flown, head } = travelledPathParts(route, Y, t);
      expect(head[0]).toEqual(flown.at(-1));
    }
  });

  it('counts the completed legs: the visited stops, and every leg once home again', () => {
    const mid = (departFromStopUtc(route, Y, 4) + arrivalUtc(route, Y, 5)) / 2;
    expect(travelledPathParts(route, Y, departure - 1).completedLegs).toBe(0);
    expect(travelledPathParts(route, Y, mid).completedLegs).toBe(5);
    expect(travelledPathParts(route, Y, arrivalUtc(route, Y, 5)).completedLegs).toBe(6);
    expect(travelledPathParts(route, Y, finish).completedLegs).toBe(n + 1);
  });

  it('keeps the flown legs unchanged while Santa flies one leg', () => {
    const from = departFromStopUtc(route, Y, 7);
    const to = arrivalUtc(route, Y, 8);
    const early = travelledPathParts(route, Y, from + (to - from) * 0.2);
    const late = travelledPathParts(route, Y, from + (to - from) * 0.8);
    expect(late.flown).toEqual(early.flown);
    expect(late.head.length).toBeGreaterThanOrEqual(early.head.length);
  });

  it('is a single point of current leg while Santa is at a stop, before departure and once home', () => {
    for (const t of [departure - 1, arrivalUtc(route, Y, 3), finish + 1]) {
      expect(travelledPathParts(route, Y, t).head).toHaveLength(1);
    }
  });
});
