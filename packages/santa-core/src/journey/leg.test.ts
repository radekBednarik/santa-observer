import { describe, expect, it } from 'vitest';
import {
  ARC_FRACTION,
  ARC_HARD_MAX_RADIUS_KM,
  ARC_MAX_RADIUS_KM,
  densifyLegGeometry,
  legGeometries,
  MAX_BANK_DEG,
  MAX_TURN_DEG_PER_S,
  pivotHeadingDeg,
  sampleLeg,
  type LegGeometry,
} from './leg.ts';
import { parseRoute } from '../route/parse.ts';
import { greatCircleDistanceKm, initialBearingDeg } from '../geo/geo.ts';
import { buildRouteFixture, type FixtureStop } from '../test-utils/route-fixture.ts';
import type { GeoPoint, Route } from '../route/schema.ts';

/** Shortest signed difference to - from, in (-180, 180]. */
const diff = (from: number, to: number) => {
  const d = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

const stop = (id: string, lat: number, lon: number, arrivalOffsetSeconds: number): FixtureStop => ({
  id,
  name: id,
  country: 'Testland',
  countryCode: 'TL',
  lat,
  lon,
  timeZone: 'Etc/GMT',
  utcOffsetMinutes: 0,
  arrivalOffsetSeconds,
  gifts: 1,
});

/**
 * Small route at UTC+0: home at the North Pole, then the given stops with arrivals `gapS`
 * seconds apart (first arrival 600 s after local midnight).
 */
function routeOf(points: [number, number][], gapS = 600, dwellSeconds = 20): Route {
  const stops = points.map(([lat, lon], i) => stop(`tl-s${String(i)}`, lat, lon, 600 + i * gapS));
  // Geometry needs no schema checks (the schema requires 200+ stops).
  return {
    schemaVersion: 2,
    routeVersion: 'test',
    home: { lat: 90, lon: 0 },
    departureLocalMidnightOffsetMinutes: 0,
    dwellSeconds,
    returnFlightSeconds: 3600,
    stops,
    attribution: 'test',
    worldPopulation: { count: stops.length, source: 'test' },
    landSpans: [...stops, null].map(() => []),
  };
}

/** Heading of travel measured from two samples `dKm` apart. */
const travelBearing = (leg: LegGeometry, km: number, dKm = 1e-3) =>
  initialBearingDeg(sampleLeg(leg, km).position, sampleLeg(leg, km + dKm).position);

describe('legGeometries', () => {
  // Fly east along the equator, then turn north (90° left) at (0, 10).
  const left = routeOf([
    [0, 0],
    [0, 10],
    [10, 10],
  ]);
  const legs = legGeometries(left);

  it('has one leg per stop plus the flight home, from home through the stops', () => {
    expect(legs).toHaveLength(left.stops.length + 1);
    expect(legs[0]!.from).toEqual({ lat: 90, lon: 0 });
    expect(legs[1]!.from).toEqual({ lat: 0, lon: 0 });
    expect(legs[3]!.to).toEqual(left.home);
  });

  it('is cached per route', () => {
    expect(legGeometries(left)).toBe(legs);
  });

  it('has no arc on the first leg from home', () => {
    expect(legs[0]!.arc).toBeNull();
    expect(legs[0]!.pivot).toBeNull();
    expect(legs[0]!.departureHeadingDeg).toBeCloseTo(180, 6);
  });

  it('starts every later leg with the previous arrival heading', () => {
    for (let i = 1; i < legs.length; i++) {
      const prev = legs[i - 1]!;
      const leg = legs[i]!;
      const start = leg.pivot ? leg.pivot.fromDeg : sampleLeg(leg, 0).headingDeg;
      expect(Math.abs(diff(prev.arrivalHeadingDeg, start))).toBeLessThan(1e-6);
    }
  });

  it('turns left on a departure arc whose radius scales with the leg', () => {
    const leg = legs[2]!;
    expect(leg.arc).not.toBeNull();
    const legKm = greatCircleDistanceKm(leg.from, leg.to);
    expect(leg.arc!.radiusKm).toBeCloseTo(Math.min(ARC_MAX_RADIUS_KM, ARC_FRACTION * legKm), 9);
    expect(leg.arc!.turnSign).toBe(-1);
    // Turns about 90° (from east to roughly north).
    expect((leg.arc!.turnRad * 180) / Math.PI).toBeGreaterThan(80);
    expect((leg.arc!.turnRad * 180) / Math.PI).toBeLessThan(100);
    // Mid-arc Santa is north-east of the stop, inside the turn.
    const mid = sampleLeg(leg, leg.arcKm / 2).position;
    expect(mid.lat).toBeGreaterThan(0);
    expect(mid.lon).toBeGreaterThan(10);
  });

  it('keeps the arc small: radius limits and at most a quarter of the leg', () => {
    for (const leg of legs) {
      if (!leg.arc) continue;
      expect(leg.arc.radiusKm).toBeLessThanOrEqual(
        ARC_FRACTION * greatCircleDistanceKm(leg.from, leg.to) + 1e-9,
      );
      expect(leg.arc.radiusKm).toBeLessThanOrEqual(ARC_MAX_RADIUS_KM); // slow legs only here
      expect(leg.arcKm / leg.totalKm).toBeLessThanOrEqual(0.25);
    }
  });

  it('leaves the arc tangent to the course to the next stop', () => {
    const leg = legs[2]!;
    const atExit = sampleLeg(leg, leg.arcKm).headingDeg;
    expect(Math.abs(diff(atExit, initialBearingDeg(leg.straightFrom, leg.to)))).toBeLessThan(1e-6);
    expect(Math.abs(diff(atExit, sampleLeg(leg, leg.arcKm + 1e-9).headingDeg))).toBeLessThan(1e-3);
  });

  it('ends exactly on the next stop', () => {
    for (const leg of legs) {
      expect(sampleLeg(leg, leg.totalKm).position.lat).toBe(leg.to.lat);
      if (Math.abs(leg.to.lat) !== 90)
        expect(sampleLeg(leg, leg.totalKm).position.lon).toBe(leg.to.lon);
    }
  });

  it('faces the direction of travel along the arc and the straight part', () => {
    const leg = legs[2]!;
    for (const f of [0.01, 0.25, 0.5, 0.75, 0.99]) {
      const km = leg.arcKm * f;
      expect(Math.abs(diff(sampleLeg(leg, km).headingDeg, travelBearing(leg, km)))).toBeLessThan(
        0.5,
      );
    }
    for (const f of [0.1, 0.5, 0.9]) {
      const km = leg.arcKm + leg.straightKm * f;
      expect(Math.abs(diff(sampleLeg(leg, km).headingDeg, travelBearing(leg, km)))).toBeLessThan(
        0.5,
      );
    }
  });

  it('banks into the turn, smoothly, at most MAX_BANK_DEG, level on the straight', () => {
    const leg = legs[2]!;
    expect(sampleLeg(leg, 0).bankDeg).toBeCloseTo(0, 9);
    expect(sampleLeg(leg, leg.arcKm).bankDeg).toBeCloseTo(0, 6);
    expect(sampleLeg(leg, leg.arcKm + 1).bankDeg).toBe(0);
    const mid = sampleLeg(leg, leg.arcKm / 2).bankDeg;
    expect(mid).toBeLessThan(0); // left turn leans left
    expect(Math.abs(mid)).toBeCloseTo(MAX_BANK_DEG, 6);
    for (let k = 0; k <= 100; k++) {
      expect(Math.abs(sampleLeg(leg, (leg.arcKm * k) / 100).bankDeg)).toBeLessThanOrEqual(
        MAX_BANK_DEG,
      );
    }
  });

  it('turns right to the right', () => {
    const right = legGeometries(
      routeOf([
        [0, 0],
        [0, 10],
        [-10, 10],
      ]),
    );
    expect(right[2]!.arc!.turnSign).toBe(1);
    expect(sampleLeg(right[2]!, right[2]!.arcKm / 2).bankDeg).toBeGreaterThan(0);
    expect(sampleLeg(right[2]!, right[2]!.arcKm / 2).position.lat).toBeLessThan(0);
  });

  it('makes a U-turn as a right-hand arc and still reaches the next stop', () => {
    // Fly south along the prime meridian, then back north.
    const u = legGeometries(
      routeOf([
        [10, 0],
        [0, 0],
        [8, 0],
      ]),
    );
    const leg = u[2]!;
    expect(leg.arc!.turnSign).toBe(1);
    expect((leg.arc!.turnRad * 180) / Math.PI).toBeGreaterThan(170);
    expect(sampleLeg(leg, leg.totalKm).position).toEqual({ lat: 8, lon: 0 });
    // Right turn from south swings west.
    expect(sampleLeg(leg, leg.arcKm / 2).position.lon).toBeLessThan(0);
    // The exit is about two radii west, so the course back is a little east of north.
    const exitHeading = diff(0, sampleLeg(leg, leg.arcKm).headingDeg);
    expect(exitHeading).toBeGreaterThan(0);
    expect(exitHeading).toBeLessThan(10);
  });

  it('flies straight on without an arc when the next stop is straight ahead', () => {
    const straight = legGeometries(
      routeOf([
        [20, 0],
        [10, 0],
        [0, 0],
      ]),
    );
    expect(straight[1]!.arc).toBeNull();
    expect(straight[2]!.arc).toBeNull();
    expect(straight[2]!.pivot).toBeNull();
    expect(straight[2]!.arcKm).toBe(0);
  });

  it('gets a 250 m radius on a 5 km hop with enough flight time', () => {
    // 5 km north-east hop after flying east, 600 s of flight.
    const hop = legGeometries(
      routeOf([
        [0, 0],
        [0, 10],
        [0.0318, 10.0318],
      ]),
    );
    const leg = hop[2]!;
    expect(greatCircleDistanceKm(leg.from, leg.to)).toBeCloseTo(5, 0);
    expect(leg.arc!.radiusKm).toBeCloseTo(0.05 * greatCircleDistanceKm(leg.from, leg.to), 9);
  });

  it('widens the arc beyond the usual cap on very fast legs to keep the turn gentle', () => {
    // 90° left after flying east, then ~5000 km north in 160 s (about 31 km/s).
    const fast = routeOf(
      [
        [0, 0],
        [0, 10],
        [45, 10],
      ],
      180,
    );
    const leg = legGeometries(fast)[2]!;
    expect(leg.arc).not.toBeNull();
    expect(leg.arc!.radiusKm).toBeGreaterThan(ARC_MAX_RADIUS_KM);
    expect(leg.arc!.radiusKm).toBeLessThanOrEqual(
      ARC_FRACTION * greatCircleDistanceKm(leg.from, leg.to),
    );
    const arcSeconds = (160 * leg.arcKm) / leg.totalKm;
    expect(leg.arc!.turnRad / (Math.PI / 180) / arcSeconds).toBeLessThanOrEqual(
      MAX_TURN_DEG_PER_S + 1e-9,
    );
  });

  it('never exceeds the hard radius limit: an extremely fast leg pivots instead', () => {
    // 90° left, then ~5000 km north in 40 s (125 km/s) would need a ~265 km radius.
    const extreme = routeOf(
      [
        [0, 0],
        [0, 10],
        [45, 10],
      ],
      60,
    );
    const leg = legGeometries(extreme)[2]!;
    expect(leg.arc).toBeNull();
    expect(leg.pivot).not.toBeNull();
    for (const l of legGeometries(extreme)) {
      if (l.arc) expect(l.arc.radiusKm).toBeLessThanOrEqual(ARC_HARD_MAX_RADIUS_KM);
    }
  });

  it('pivots in place instead of an arc when the flight is too short to turn gently', () => {
    // 5 s between take-off and arrival on the 120° turn.
    const quick = routeOf(
      [
        [0, 0],
        [0, 10],
        [-0.0225, 10.039],
      ],
      25,
    );
    const leg = legGeometries(quick)[2]!;
    expect(leg.arc).toBeNull();
    expect(leg.pivot).not.toBeNull();
    const { fromDeg, toDeg, seconds } = leg.pivot!;
    expect(fromDeg).toBeCloseTo(90, 6);
    expect(Math.abs(diff(toDeg, initialBearingDeg(leg.from, leg.to)))).toBeLessThan(1e-9);
    expect(seconds).toBeCloseTo((1.5 * Math.abs(diff(fromDeg, toDeg))) / MAX_TURN_DEG_PER_S, 9);
    expect(seconds).toBeLessThanOrEqual(quick.dwellSeconds);
    // Peak rate ≤ MAX_TURN_DEG_PER_S, sampled every 10 ms.
    let peak = 0;
    for (let t = 0; t < seconds; t += 0.01) {
      const a = pivotHeadingDeg(leg.pivot!, t / seconds);
      const b = pivotHeadingDeg(leg.pivot!, Math.min(1, (t + 0.01) / seconds));
      peak = Math.max(peak, Math.abs(diff(a, b)) / 0.01);
    }
    expect(peak).toBeLessThanOrEqual(MAX_TURN_DEG_PER_S + 1e-6);
    expect(pivotHeadingDeg(leg.pivot!, 0)).toBeCloseTo(fromDeg, 9);
    expect(Math.abs(diff(pivotHeadingDeg(leg.pivot!, 1), toDeg))).toBeLessThan(1e-9);
    expect(leg.departureHeadingDeg).toBeCloseTo(toDeg, 9);
  });

  it('keeps the heading through a stop at the same place', () => {
    const same = legGeometries(
      routeOf([
        [0, 0],
        [0, 10],
        [0, 10],
        [10, 10],
      ]),
    );
    const zero = same[2]!;
    expect(zero.arc).toBeNull();
    expect(zero.pivot).toBeNull();
    expect(zero.arrivalHeadingDeg).toBeCloseTo(same[1]!.arrivalHeadingDeg, 9);
    expect(sampleLeg(zero, 0).headingDeg).toBeCloseTo(same[1]!.arrivalHeadingDeg, 9);
    expect(same[3]!.arc).not.toBeNull();
  });

  it('draws a turn across the antimeridian the short way', () => {
    const am = legGeometries(
      routeOf([
        [0, 170],
        [0, 179.9],
        [10, -170],
      ]),
    );
    const leg = am[2]!;
    expect(leg.arc).not.toBeNull();
    for (let k = 0; k <= 20; k++) {
      const { lon } = sampleLeg(leg, (leg.totalKm * k) / 20).position;
      expect(lon).toBeGreaterThanOrEqual(-180);
      expect(lon).toBeLessThan(180);
      expect(Math.abs(lon) > 160 || k === 20).toBe(true);
    }
  });

  it('keeps a meaningful longitude at the North Pole on the first and last legs', () => {
    const first = legs[0]!;
    expect(sampleLeg(first, 0).position).toEqual({ lat: 90, lon: 0 });
    const home = legs[3]!;
    expect(home.to).toEqual({ lat: 90, lon: 0 });
    const landed = sampleLeg(home, home.totalKm).position;
    expect(landed.lat).toBe(90);
    expect(landed.lon).toBeCloseTo(home.straightFrom.lon, 9);
    expect(home.arrivalHeadingDeg).toBeCloseTo(0, 6);
    // Just before landing Santa flies due north along the same meridian.
    const before = sampleLeg(home, home.totalKm - 0.01);
    expect(before.position.lon).toBeCloseTo(home.straightFrom.lon, 6);
    expect(Math.abs(diff(before.headingDeg, 0))).toBeLessThan(1e-6);
  });

  it('uses the first stop longitude for the pole on the first leg', () => {
    const r = routeOf([
      [10, 40],
      [10, 50],
    ]);
    const p = sampleLeg(legGeometries(r)[0]!, 0).position;
    expect(p).toEqual({ lat: 90, lon: 40 });
  });

  it('keeps every invariant on every leg of the 200-stop fixture', () => {
    const fixture = parseRoute(buildRouteFixture());
    const all = legGeometries(fixture);
    all.forEach((leg, i) => {
      expect(Number.isFinite(leg.totalKm)).toBe(true);
      expect(leg.arc !== null && leg.pivot !== null).toBe(false);
      if (i > 0) {
        const start = leg.pivot ? leg.pivot.fromDeg : sampleLeg(leg, 0).headingDeg;
        expect(Math.abs(diff(all[i - 1]!.arrivalHeadingDeg, start))).toBeLessThan(1e-6);
      }
      if (leg.arc) {
        expect(leg.arcKm / leg.totalKm).toBeLessThanOrEqual(0.25);
        const exit = sampleLeg(leg, leg.arcKm).headingDeg;
        expect(Math.abs(diff(exit, initialBearingDeg(leg.straightFrom, leg.to)))).toBeLessThan(
          1e-6,
        );
        expect(leg.arc.turnRad).toBeLessThan(1.1 * Math.PI);
      }
      // Heading at the very end matches the stored arrival heading.
      const nearEnd = sampleLeg(leg, leg.totalKm - Math.min(0.01, leg.totalKm / 2)).headingDeg;
      if (leg.totalKm > 1)
        expect(Math.abs(diff(nearEnd, leg.arrivalHeadingDeg))).toBeLessThan(0.01);
    });
  });

  it('is deterministic: the same route data gives the same geometry', () => {
    const a = legGeometries(parseRoute(buildRouteFixture()));
    const b = legGeometries(parseRoute(buildRouteFixture()));
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });

  it('pivots on the same side an arc would for a near-U-turn', () => {
    // South along the meridian, then a hop almost straight back, 5 s of flight.
    const r = routeOf(
      [
        [10, 0],
        [0, 0],
        [0.03, -0.0001],
      ],
      25,
    );
    const { pivot } = legGeometries(r)[2]!;
    expect(pivot).not.toBeNull();
    expect(pivot!.turnDeg).toBeGreaterThan(0);
    expect(Math.abs(diff(pivotHeadingDeg(pivot!, 1), pivot!.toDeg))).toBeLessThan(1e-9);
  });
});

describe('densifyLegGeometry', () => {
  const r = routeOf([
    [0, 0],
    [0, 10],
    [10, 10],
  ]);
  const leg = legGeometries(r)[2]!;

  it('starts at the leg start and ends at the given distance', () => {
    const pts = densifyLegGeometry(leg, leg.totalKm, 100);
    expect(pts[0]).toEqual([leg.from.lon, leg.from.lat]);
    expect(pts.at(-1)).toEqual([leg.to.lon, leg.to.lat]);
    const partial = densifyLegGeometry(leg, leg.arcKm / 2, 100);
    const p = sampleLeg(leg, leg.arcKm / 2).position;
    expect(partial.at(-1)).toEqual([p.lon, p.lat]);
  });

  it('draws a 90° arc with 12 segments at 100 km steps, fewer at coarse steps, off the straight line', () => {
    const pts = densifyLegGeometry(leg, leg.arcKm, 100);
    expect(pts.length).toBeGreaterThanOrEqual(13);
    expect(densifyLegGeometry(leg, leg.arcKm, 300).length).toBeLessThanOrEqual(6);
    // Points on the arc lie east of the stop (the turn swings out before heading north).
    expect(pts.slice(1).every(([lon]) => lon > 10)).toBe(true);
  });

  it('keeps points at most stepKm apart on the straight part', () => {
    const pts = densifyLegGeometry(leg, leg.totalKm, 100);
    for (let i = 1; i < pts.length; i++) {
      const a: GeoPoint = { lon: pts[i - 1]![0], lat: pts[i - 1]![1] };
      const b: GeoPoint = { lon: pts[i]![0], lat: pts[i]![1] };
      expect(greatCircleDistanceKm(a, b)).toBeLessThanOrEqual(100 + 1e-6);
    }
  });

  it('is just the start point at distance 0', () => {
    expect(densifyLegGeometry(leg, 0, 100)).toEqual([[leg.from.lon, leg.from.lat]]);
  });
});
