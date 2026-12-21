import { describe, expect, it } from 'vitest';
import { parseRoute, RouteValidationError } from './parse.ts';
import {
  buildEncounterFixture,
  buildRefreshmentFixture,
  buildRouteFixture,
  fixtureLegFlightSeconds,
  type FixtureStop,
} from '../test-utils/route-fixture.ts';

/** Replace one stop (by index) with a modified copy. */
function withStop(index: number, patch: Partial<FixtureStop>) {
  return buildRouteFixture({
    stops: (stops) => stops.map((s, i) => (i === index ? { ...s, ...patch } : s)),
  });
}

/** `path` matches exactly or as a prefix segment ('stops.3' matches 'stops.3.lat', not 'stops.30'). */
function pathMatches(actual: string, expected: string): boolean {
  return actual === expected || actual.startsWith(`${expected}.`);
}

function expectInvalid(input: unknown, expectedPath?: string): RouteValidationError {
  let caught: unknown;
  try {
    parseRoute(input);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RouteValidationError);
  const error = caught as RouteValidationError;
  if (expectedPath !== undefined) {
    expect(pathMatches(error.path, expectedPath), `path '${error.path}'`).toBe(true);
  }
  return error;
}

/** Schema accepts the value at `path`; any remaining error must come from elsewhere. */
function expectNotInvalidAt(input: unknown, path: string): void {
  try {
    parseRoute(input);
  } catch (error) {
    expect(error).toBeInstanceOf(RouteValidationError);
    expect(pathMatches((error as RouteValidationError).path, path)).toBe(false);
  }
}

describe('parseRoute', () => {
  it('accepts the synthetic fixture and returns an equivalent route', () => {
    const fixture = buildRouteFixture();
    const route = parseRoute(fixture);
    expect(route).toEqual(fixture);
  });

  it('returns a deeply frozen route so cached derivations stay valid', () => {
    const route = parseRoute(buildRouteFixture());
    expect(Object.isFrozen(route)).toBe(true);
    expect(Object.isFrozen(route.home)).toBe(true);
    expect(Object.isFrozen(route.stops)).toBe(true);
    expect(Object.isFrozen(route.stops[0])).toBe(true);
  });

  describe('top-level fields', () => {
    it('rejects unknown properties on the route', () => {
      expectInvalid({ ...buildRouteFixture(), extra: true });
    });

    it('rejects unknown properties on a stop', () => {
      expectInvalid(withStop(3, { extra: 1 } as Partial<FixtureStop>), 'stops.3');
    });

    it('requires schemaVersion 2', () => {
      expectInvalid(buildRouteFixture({ route: { schemaVersion: 1 as 2 } }), 'schemaVersion');
    });

    describe('gift totals and land spans (specs/007)', () => {
      const land = (legCount: number): [number, number][][] =>
        Array.from({ length: legCount }, (_, i) => (i % 3 === 0 ? [[0.2, 0.5]] : []));

      it('accepts in-flight gifts with land spans', () => {
        const route = parseRoute(buildRouteFixture({ flightGifts: 1000, landSpans: land }));
        expect(route.worldPopulation.count).toBeGreaterThan(1000);
        expect(route.landSpans).toHaveLength(route.stops.length + 1);
      });

      it('requires one span list per leg', () => {
        expectInvalid(
          buildRouteFixture({ landSpans: (n) => Array.from({ length: n - 1 }, () => []) }),
          'landSpans',
        );
      });

      it('rejects spans that are reversed, out of range, unsorted or overlapping', () => {
        const withLeg0 = (spans: [number, number][]) =>
          buildRouteFixture({
            landSpans: (n) => Array.from({ length: n }, (_, i) => (i === 0 ? spans : [])),
          });
        expectInvalid(withLeg0([[0.5, 0.4]]), 'landSpans.0.0');
        expectInvalid(withLeg0([[0.5, 1.2]]), 'landSpans.0.0.1');
        expectInvalid(withLeg0([[-0.1, 0.2]]), 'landSpans.0.0.0');
        expectInvalid(
          withLeg0([
            [0.5, 0.6],
            [0.1, 0.2],
          ]),
          'landSpans.0.1',
        );
        expectInvalid(
          withLeg0([
            [0.1, 0.4],
            [0.3, 0.6],
          ]),
          'landSpans.0.1',
        );
      });

      it('rejects stop gifts above the world population', () => {
        expectInvalid(
          buildRouteFixture({ route: { worldPopulation: { count: 1, source: 'x' } } }),
          'worldPopulation.count',
        );
      });

      it('rejects in-flight gifts without any land', () => {
        expectInvalid(buildRouteFixture({ flightGifts: 10 }), 'landSpans');
      });

      it('requires a whole, positive population with a source', () => {
        expectInvalid(
          buildRouteFixture({ route: { worldPopulation: { count: 1.5, source: 'x' } } }),
          'worldPopulation.count',
        );
        expectInvalid(
          buildRouteFixture({ route: { worldPopulation: { count: 10, source: '' } } }),
          'worldPopulation.source',
        );
      });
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
      const error = expectInvalid(buildRouteFixture({ stops: (s) => s.slice(0, 199) }));
      expect(error.path).toBe('stops');
    });

    it('accepts exactly 400 stops and rejects 401 otherwise valid stops', () => {
      const route400 = buildRouteFixture({ countMultiplier: 2 });
      expect(parseRoute(route400).stops).toHaveLength(400);

      // One more stop after the last one (UTC-12, 300 s after midnight): only the count is wrong.
      const last = route400.stops[399]!;
      const extra = {
        ...last,
        id: 'zz-extra-401',
        utcOffsetMinutes: -720,
        arrivalOffsetSeconds: 300,
      };
      const error = expectInvalid({ ...route400, stops: [...route400.stops, extra] });
      expect(error.path).toBe('stops');
    });

    it.each([
      ['dwellSeconds', 1],
      ['dwellSeconds', 120],
      ['returnFlightSeconds', 600],
      ['returnFlightSeconds', 7200],
      ['departureLocalMidnightOffsetMinutes', -720],
      ['departureLocalMidnightOffsetMinutes', 840],
    ] as const)('accepts %s at its bound %i', (field, value) => {
      expectNotInvalidAt(buildRouteFixture({ route: { [field]: value } }), field);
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

    it.each([
      ['utcOffsetMinutes', -720],
      ['utcOffsetMinutes', 840],
      ['arrivalOffsetSeconds', 0],
      ['arrivalOffsetSeconds', 3540],
    ] as const)('accepts %s at its bound %i', (field, value) => {
      expectNotInvalidAt(withStop(199, { [field]: value }), `stops.199.${field}`);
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

    it('compares absolute arrival times across offset groups', () => {
      // Moving stop 100 to UTC+14 puts its absolute arrival far before stop 99.
      const error = expectInvalid(withStop(100, { utcOffsetMinutes: 840 }), 'stops.100');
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
      expectInvalid(undefined);
      expectInvalid('route');
      expectInvalid([]);
    });
  });
});

describe('parseRoute refreshments (specs/016)', () => {
  const base = () => buildRefreshmentFixture();
  type R = NonNullable<ReturnType<typeof buildRouteFixture>['refreshments']>[number];
  const withRefreshments = (edit: (list: R[], fx: ReturnType<typeof base>) => R[]) => {
    const fx = base();
    fx.route.refreshments = edit(fx.route.refreshments ?? [], fx);
    return fx.route;
  };

  it('accepts a route with a pit stop and an air drop, and one without any', () => {
    expect(parseRoute(base().route).refreshments).toHaveLength(2);
    expect(parseRoute(buildRouteFixture()).refreshments).toBeUndefined();
  });

  it('rejects a bad id, kind or position', () => {
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, id: 'pit' }, l[1]!]),
      'refreshments.0.id',
    );
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, kind: 'picnic' as R['kind'] }, l[1]!]),
      'refreshments.0.kind',
    );
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, at: 0 }, l[1]!]),
      'refreshments.0.at',
    );
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, at: 1 }, l[1]!]),
      'refreshments.0.at',
    );
  });

  it('keeps refreshments between delivery stops, in leg order', () => {
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, leg: 0 }, l[1]!]),
      'refreshments.0',
    );
    expectInvalid(
      withRefreshments((l, fx) => [l[0]!, { ...l[1]!, leg: fx.route.stops.length }]),
      'refreshments.1',
    );
    expectInvalid(
      withRefreshments((l) => [l[1]!, l[0]!]),
      'refreshments.1',
    );
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[1]!, leg: l[0]!.leg }]),
      'refreshments.1',
    );
  });

  it('requires the kind duration', () => {
    expectInvalid(
      withRefreshments((l) => [{ ...l[0]!, durationSeconds: 120 }, l[1]!]),
      'refreshments.0.durationSeconds',
    );
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[1]!, durationSeconds: 180 }]),
      'refreshments.1.durationSeconds',
    );
  });

  it('puts pit stops on land, on legs long enough, with names and country', () => {
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[0]!, id: 'rf-wet', leg: l[1]!.leg }]),
      'refreshments.1',
    );
    const short = buildRefreshmentFixture();
    let shortLeg = 1;
    while (fixtureLegFlightSeconds(short.route, shortLeg) >= 360) shortLeg++;
    short.route.refreshments = [{ ...short.route.refreshments![0]!, leg: shortLeg }];
    expectInvalid(short.route, 'refreshments.0');
    const { names: _names, ...nameless } = base().route.refreshments![0]!;
    expectInvalid(
      withRefreshments((l) => [nameless, l[1]!]),
      'refreshments.0',
    );
  });

  it('puts air drops over water for their whole length, without names', () => {
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[1]!, at: 0.99 }]),
      'refreshments.1',
    );
    const fx = base();
    fx.route.landSpans[fx.dropLeg] = [[0.3, 0.31]];
    expectInvalid(fx.route, 'refreshments.1');
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[1]!, country: 'Testland' }]),
      'refreshments.1',
    );
  });

  it('rejects duplicate ids and stand names', () => {
    expectInvalid(
      withRefreshments((l) => [l[0]!, { ...l[1]!, id: 'rf-pit' }]),
      'refreshments.1',
    );
    const fx = base();
    let other = fx.pitLeg + 1;
    while (other === fx.dropLeg || fixtureLegFlightSeconds(fx.route, other) < 400) {
      other++;
    }
    const pit = fx.route.refreshments![0]!;
    fx.route.refreshments = [pit, { ...pit, id: 'rf-pit-2', leg: other }];
    expectInvalid(fx.route, 'refreshments.1');
  });
});

describe('encounter rules (specs/024)', () => {
  const valid = () => buildEncounterFixture().route;

  it('accepts one encounter of every kind', () => {
    expect(parseRoute(valid()).encounters).toHaveLength(7);
  });

  it('rejects a missing kind', () => {
    const route = valid();
    route.encounters = (route.encounters ?? []).filter((e) => e.kind !== 'ufo');
    expect(() => parseRoute(route)).toThrow(/'ufo' is missing/);
  });

  it('rejects an encounter that runs past the next stop', () => {
    const route = valid();
    const first = route.encounters?.[0];
    if (first) first.at = 0.99;
    expect(() => parseRoute(route)).toThrow(/end before the next stop/);
  });

  it('rejects encounters out of time order', () => {
    const route = valid();
    route.encounters?.reverse();
    expect(() => parseRoute(route)).toThrow(/time order/);
  });

  it('rejects an encounter over a refreshment', () => {
    const fx = buildEncounterFixture();
    const route = fx.route;
    const first = route.encounters?.[0];
    if (!first) throw new Error('fixture');
    // Same leg and start as the air drop.
    route.encounters = [
      { ...first, leg: fx.dropLeg, at: 0.25 },
      ...(route.encounters ?? []).slice(1),
    ].sort((a, b) => a.leg - b.leg);
    expect(() => parseRoute(route)).toThrow(/overlaps refreshment 'rf-drop'/);
  });

  it('rejects a wrong duration', () => {
    const route = valid();
    const first = route.encounters?.[0];
    if (first) first.durationSeconds = 60;
    expect(() => parseRoute(route)).toThrow();
  });
});
