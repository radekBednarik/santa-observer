import { describe, expect, it } from 'vitest';
import { parseRoute } from '../route/parse.ts';
import { buildRouteFixture, type FixtureRoute } from './route-fixture.ts';

// Self-contained haversine so the fixture's guarantees do not depend on the code under test.
const R = 6371.0088;
const rad = Math.PI / 180;
function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Max leg speed in km/s, including the first leg from home (no dwell before it). */
function maxLegSpeed(route: FixtureRoute): number {
  const rel = (s: FixtureRoute['stops'][number]) =>
    -s.utcOffsetMinutes * 60 + s.arrivalOffsetSeconds;
  let previous = route.home;
  let previousTime = -route.departureLocalMidnightOffsetMinutes * 60;
  let max = 0;
  route.stops.forEach((stop, i) => {
    const flight = rel(stop) - previousTime - (i === 0 ? 0 : route.dwellSeconds);
    max = Math.max(max, km(previous, stop) / flight);
    previous = stop;
    previousTime = rel(stop);
  });
  return max;
}

describe('buildRouteFixture', () => {
  it.each([1, 2])('is a valid route with countMultiplier %i', (countMultiplier) => {
    const route = parseRoute(buildRouteFixture({ countMultiplier }));
    expect(route.stops).toHaveLength(200 * countMultiplier);
  });

  it.each([1, 2])('keeps every leg under 40 km/s with countMultiplier %i', (countMultiplier) => {
    expect(maxLegSpeed(buildRouteFixture({ countMultiplier }))).toBeLessThan(40);
  });

  it('has a consecutive antimeridian leg from Apia to Suva', () => {
    const { stops } = buildRouteFixture();
    const apia = stops.findIndex((s) => s.id === 'ws-apia');
    const suva = stops[apia + 1]!;
    expect(suva.id).toBe('fj-suva');
    expect(Math.sign(stops[apia]!.lon)).toBe(-1);
    expect(Math.sign(suva.lon)).toBe(1);
    expect(km(stops[apia]!, suva)).toBeLessThan(1500);
  });

  it('includes a stop above 75°N and starts from the North Pole', () => {
    const route = buildRouteFixture();
    expect(route.home).toEqual({ lat: 90, lon: 0 });
    expect(route.stops.some((s) => s.lat > 75)).toBe(true);
  });
});
