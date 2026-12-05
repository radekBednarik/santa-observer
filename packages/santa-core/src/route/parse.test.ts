import { describe, expect, it } from 'vitest';
import { parseRoute, RouteValidationError } from './parse.ts';
import { buildRouteFixture, type FixtureStop } from '../test-utils/route-fixture.ts';

/** Replace one stop (by index) with a modified copy. */
function withStop(index: number, patch: Partial<FixtureStop>) {
  return buildRouteFixture({
    stops: (stops) => stops.map((s, i) => (i === index ? { ...s, ...patch } : s)),
  });
}

function expectInvalid(input: unknown, pathFragment?: string): RouteValidationError {
  let caught: unknown;
  try {
    parseRoute(input);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RouteValidationError);
  const error = caught as RouteValidationError;
  if (pathFragment !== undefined) expect(error.path).toContain(pathFragment);
  return error;
}

describe('parseRoute', () => {
  it('accepts the synthetic fixture and returns an equivalent route', () => {
    const fixture = buildRouteFixture();
    const route = parseRoute(fixture);
    expect(route.stops).toHaveLength(200);
    expect(route.stops[0]?.id).toBe(fixture.stops[0]?.id);
    expect(route.home).toEqual({ lat: 90, lon: 0 });
  });

  describe('top-level fields', () => {
    it('rejects unknown properties on the route', () => {
      expectInvalid({ ...buildRouteFixture(), extra: true });
    });

    it('rejects unknown properties on a stop', () => {
      expectInvalid(withStop(3, { extra: 1 } as Partial<FixtureStop>), 'stops.3');
    });

    it('requires schemaVersion 1', () => {
      expectInvalid(buildRouteFixture({ route: { schemaVersion: 2 as 1 } }), 'schemaVersion');
    });

    it.each(['2026', '26.1', '2026.x', 'v2026.1'])('rejects routeVersion %s', (routeVersion) => {
      expectInvalid(buildRouteFixture({ route: { routeVersion } }), 'routeVersion');
    });

    it.each([0, 121, 1.5])('rejects dwellSeconds %s', (dwellSeconds) => {
      expectInvalid(buildRouteFixture({ route: { dwellSeconds } }), 'dwellSeconds');
    });

    it.each([599, 7201])('rejects returnFlightSeconds %s', (returnFlightSeconds) => {
      expectInvalid(buildRouteFixture({ route: { returnFlightSeconds } }), 'returnFlightSeconds');
    });

    it('rejects fewer than 200 stops', () => {
      expectInvalid(buildRouteFixture({ stops: (s) => s.slice(0, 199) }), 'stops');
    });

    it('rejects more than 400 stops', () => {
      const route = buildRouteFixture();
      const extra = Array.from({ length: 201 }, (_, i) => ({
        ...route.stops[route.stops.length - 1]!,
        id: `zz-extra-${String(i)}`,
      }));
      expectInvalid({ ...route, stops: [...route.stops, ...extra] }, 'stops');
    });
  });

  describe('stop fields', () => {
    it.each(['CZ-prague', 'cz_prague', 'c-prague', 'cz-Prague', 'cz-'])('rejects id %s', (id) => {
      expectInvalid(withStop(5, { id }), 'stops.5.id');
    });

    it.each(['cz', 'CZE', 'C1'])('rejects countryCode %s', (countryCode) => {
      expectInvalid(withStop(5, { countryCode }), 'stops.5.countryCode');
    });

    it.each([-90.01, 90.01])('rejects lat %s', (lat) => {
      expectInvalid(withStop(5, { lat }), 'stops.5.lat');
    });

    it.each([-180.01, 180.01])('rejects lon %s', (lon) => {
      expectInvalid(withStop(5, { lon }), 'stops.5.lon');
    });

    it('accepts the boundary coordinates', () => {
      expect(() => parseRoute(withStop(5, { lat: -90, lon: 180 }))).not.toThrow();
    });

    it.each([-721, 841, 60.5])('rejects utcOffsetMinutes %s', (utcOffsetMinutes) => {
      expectInvalid(withStop(199, { utcOffsetMinutes }), 'stops.199.utcOffsetMinutes');
    });

    it.each([-1, 3541, 10.5])('rejects arrivalOffsetSeconds %s', (arrivalOffsetSeconds) => {
      expectInvalid(withStop(10, { arrivalOffsetSeconds }), 'stops.10.arrivalOffsetSeconds');
    });

    it.each([-1, 2.5])('rejects gifts %s', (gifts) => {
      expectInvalid(withStop(5, { gifts }), 'stops.5.gifts');
    });

    it('accepts zero gifts', () => {
      expect(() => parseRoute(withStop(5, { gifts: 0 }))).not.toThrow();
    });
  });

  describe('cross-field rules', () => {
    it('rejects duplicate stop ids', () => {
      const route = buildRouteFixture();
      const duplicate = route.stops[0]!.id;
      const error = expectInvalid(withStop(7, { id: duplicate }), 'stops.7.id');
      expect(error.reason).toMatch(/duplicate/i);
    });

    it('rejects arrivals that are not strictly increasing in array order', () => {
      const route = buildRouteFixture();
      const stops = [...route.stops];
      [stops[20], stops[21]] = [stops[21]!, stops[20]!];
      const error = expectInvalid({ ...route, stops }, 'stops.21');
      expect(error.reason).toMatch(/increasing|order/i);
    });

    it('rejects a gap between consecutive arrivals smaller than dwellSeconds + 1 s', () => {
      const route = buildRouteFixture();
      const prev = route.stops[30]!;
      const next = route.stops[31]!;
      // Same offset group in the fixture: place `next` exactly dwellSeconds after `prev`.
      expect(next.utcOffsetMinutes).toBe(prev.utcOffsetMinutes);
      const tooClose = withStop(31, {
        arrivalOffsetSeconds: prev.arrivalOffsetSeconds + route.dwellSeconds,
      });
      expectInvalid(tooClose, 'stops.31');

      const justEnough = withStop(31, {
        arrivalOffsetSeconds: prev.arrivalOffsetSeconds + route.dwellSeconds + 1,
      });
      expect(() => parseRoute(justEnough)).not.toThrow();
    });

    it('rejects a first arrival earlier than departure + 600 s', () => {
      // Fixture departs at UTC+14 midnight; the first stop is in the UTC+14 group.
      expectInvalid(withStop(0, { arrivalOffsetSeconds: 599 }), 'stops.0');
      expect(() => parseRoute(withStop(0, { arrivalOffsetSeconds: 600 }))).not.toThrow();
    });
  });

  describe('RouteValidationError', () => {
    it('carries the offending path and a human-readable reason', () => {
      const error = expectInvalid(withStop(12, { lat: 123 }));
      expect(error.path).toBe('stops.12.lat');
      expect(error.reason.length).toBeGreaterThan(0);
      expect(error.message).toContain('stops.12.lat');
      expect(error.message).toContain(error.reason);
      expect(error.name).toBe('RouteValidationError');
    });

    it('rejects non-object input', () => {
      expectInvalid(null);
      expectInvalid('route');
    });
  });
});
