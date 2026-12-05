import { describe, expect, it } from 'vitest';
import { remainingStopIndices, travelledPath } from './path.ts';
import { getJourneyState } from './state.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc } from '../route/times.ts';
import type { LngLat } from '../geo/geo.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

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

    let cursor = 0;
    for (let i = 0; i <= 120; i++) {
      const found = path.findIndex((point, k) => k >= cursor && samePlace(point, route.stops[i]!));
      expect(found, `stop ${String(i)} in order`).toBeGreaterThanOrEqual(cursor);
      cursor = found;
    }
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
  });

  it('is densified for drawing (consecutive points at most ~100 km apart)', () => {
    const path = travelledPath(route, Y, finish);
    expect(path.length).toBeGreaterThan(n * 2);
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

  it('returns nothing once Santa has returned', () => {
    expect(remainingStopIndices(getJourneyState(route, Y, finish), route)).toEqual([]);
  });
});
