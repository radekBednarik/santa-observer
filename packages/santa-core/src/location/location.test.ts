import { describe, expect, it } from 'vitest';
import { areaStatus, nearestStop, searchStops } from './location.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc } from '../route/times.ts';
import { getJourneyState } from '../journey/state.ts';
import { greatCircleDistanceKm } from '../geo/geo.ts';
import { buildRouteFixture, type FixtureStop } from '../test-utils/route-fixture.ts';

const Y = 2026;
const renamed: Record<number, Partial<FixtureStop>> = {
  60: { name: 'Prague', country: 'Czechia' },
  120: { name: 'São Paulo', country: 'Brazil' },
  121: { name: 'Paulo Afonso', country: 'Brazil' },
  130: { name: 'Asunción', country: 'Paraguay' },
};
const route = parseRoute(
  buildRouteFixture({ stops: (stops) => stops.map((s, i) => ({ ...s, ...renamed[i] })) }),
);

describe('searchStops', () => {
  it('is case-insensitive and finds a city by prefix', () => {
    expect(searchStops(route, 'prag')).toEqual([60]);
    expect(searchStops(route, 'PRAGUE')).toEqual([60]);
  });

  it('ignores diacritics in both the query and the names', () => {
    expect(searchStops(route, 'sao paulo')).toContain(120);
    expect(searchStops(route, 'São')).toContain(120);
    expect(searchStops(route, 'asuncion')).toEqual([130]);
  });

  it('matches country names too', () => {
    expect(searchStops(route, 'czech')).toEqual([60]);
    expect(searchStops(route, 'brazil').sort()).toEqual([120, 121]);
  });

  it('ranks name prefix matches before other matches', () => {
    // 'paulo': prefix of "Paulo Afonso", substring of "São Paulo".
    expect(searchStops(route, 'paulo')).toEqual([121, 120]);
    // 'para': prefix of the country "Paraguay" only.
    expect(searchStops(route, 'para')).toEqual([130]);
  });

  it('returns at most 10 results by default and honours a limit', () => {
    expect(searchStops(route, 'stop')).toHaveLength(10);
    expect(searchStops(route, 'stop', 3)).toHaveLength(3);
  });

  it.each(['', '   ', '\t'])('returns nothing for a blank query (%j)', (query) => {
    expect(searchStops(route, query)).toEqual([]);
  });
});

describe('nearestStop', () => {
  it('returns the stop with the smallest great-circle distance', () => {
    const prague = route.stops[60]!;
    expect(nearestStop(route, { lat: prague.lat + 0.1, lon: prague.lon - 0.1 })).toBe(60);
  });

  it('picks the true nearest stop across the antimeridian, not the nearest by longitude', () => {
    // A route where a naive lon/lat difference would choose the wrong stop.
    const across = parseRoute(
      buildRouteFixture({
        stops: (stops) =>
          stops.map((s, i) =>
            i === 0
              ? { ...s, lat: 0, lon: -179.5 } // 0.6° away across 180°
              : i === 1
                ? { ...s, lat: 0, lon: 178 } // 1.9° away on the same side
                : { ...s, lat: 60 },
          ),
      }),
    );
    expect(nearestStop(across, { lat: 0, lon: 179.9 })).toBe(0);
  });

  it('works across the antimeridian', () => {
    const apia = route.stops.findIndex((s) => s.id === 'ws-apia');
    // 179.9°E is 1.9° from Suva (178.4°E) but on the other side of 180° from Apia (-171.8°).
    const suva = route.stops.findIndex((s) => s.id === 'fj-suva');
    expect(nearestStop(route, { lat: -18, lon: 179.9 })).toBe(suva);
    expect(nearestStop(route, { lat: -13.8, lon: -171.9 })).toBe(apia);
  });
});

describe('areaStatus', () => {
  it('is upcoming with the arrival time and Santa’s current distance before arrival', () => {
    const arrival = arrivalUtc(route, Y, 150);
    const now = arrival - 3_600_000;
    const status = areaStatus(route, Y, now, 150);
    const santa = getJourneyState(route, Y, now).position;
    expect(status).toEqual({
      status: 'upcoming',
      arrivalUtc: arrival,
      distanceKm: greatCircleDistanceKm(santa, route.stops[150]!),
    });
  });

  it('is visited from the exact arrival instant', () => {
    const arrival = arrivalUtc(route, Y, 150);
    expect(areaStatus(route, Y, arrival - 1, 150).status).toBe('upcoming');
    expect(areaStatus(route, Y, arrival, 150)).toEqual({ status: 'visited', arrivalUtc: arrival });
  });

  it('throws for an index outside the route', () => {
    expect(() => areaStatus(route, Y, 0, route.stops.length)).toThrow(RangeError);
  });
});
