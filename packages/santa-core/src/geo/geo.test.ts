import { describe, expect, it } from 'vitest';
import {
  densifyLeg,
  greatCircleDistanceKm,
  initialBearingDeg,
  interpolateGreatCircle,
  unwrapLongitudes,
  type LngLat,
} from './geo.ts';

const prague = { lat: 50.0755, lon: 14.4378 };
const london = { lat: 51.5074, lon: -0.1278 };
const suva = { lat: -18.1416, lon: 178.4419 };
const apia = { lat: -13.8333, lon: -171.7667 };
const kiritimati = { lat: 1.8721, lon: -157.4278 };
const northPole = { lat: 90, lon: 0 };
const KM_PER_DEGREE = 111.195; // mean Earth radius 6371.0088 km

describe('greatCircleDistanceKm', () => {
  it('measures Prague to London within 1% of 1035 km', () => {
    expect(greatCircleDistanceKm(prague, london)).toBeGreaterThan(1035 * 0.99);
    expect(greatCircleDistanceKm(prague, london)).toBeLessThan(1035 * 1.01);
  });

  it('is zero for the same point and symmetric', () => {
    expect(greatCircleDistanceKm(prague, prague)).toBe(0);
    expect(greatCircleDistanceKm(suva, apia)).toBeCloseTo(greatCircleDistanceKm(apia, suva), 6);
  });

  it('takes the short way across the antimeridian', () => {
    expect(greatCircleDistanceKm(suva, apia)).toBeLessThan(1500);
  });
});

describe('interpolateGreatCircle', () => {
  it('returns the endpoints at fractions 0 and 1', () => {
    expect(interpolateGreatCircle(prague, london, 0)).toEqual(prague);
    expect(interpolateGreatCircle(prague, london, 1)).toEqual(london);
  });

  it('returns a midpoint equidistant from both ends at fraction 0.5', () => {
    const mid = interpolateGreatCircle(prague, london, 0.5);
    const total = greatCircleDistanceKm(prague, london);
    expect(greatCircleDistanceKm(prague, mid)).toBeCloseTo(total / 2, 1);
    expect(greatCircleDistanceKm(mid, london)).toBeCloseTo(total / 2, 1);
  });

  it('clamps fractions outside 0..1 to the endpoints', () => {
    expect(interpolateGreatCircle(prague, london, -0.5)).toEqual(prague);
    expect(interpolateGreatCircle(prague, london, 1.5)).toEqual(london);
  });

  it('leaves the North Pole along the meridian of the target, without NaN', () => {
    const total = greatCircleDistanceKm(northPole, kiritimati);
    const mid = interpolateGreatCircle(northPole, kiritimati, 0.5);
    expect(Number.isNaN(mid.lat) || Number.isNaN(mid.lon)).toBe(false);
    expect(mid.lon).toBeCloseTo(kiritimati.lon, 6);
    expect(mid.lat).toBeCloseTo(90 - total / 2 / KM_PER_DEGREE, 1);
  });

  it('reaches the North Pole at the end of a leg heading home', () => {
    const end = interpolateGreatCircle(apia, northPole, 1);
    expect(end.lat).toBe(90);
    // 0.1% of the ~11,546 km leg remains: about 11.5 km, i.e. ~0.104° below the pole.
    const total = greatCircleDistanceKm(apia, northPole);
    const nearEnd = interpolateGreatCircle(apia, northPole, 0.999);
    expect(nearEnd.lat).toBeCloseTo(90 - (total * 0.001) / KM_PER_DEGREE, 3);
  });

  it('stays continuous across the antimeridian', () => {
    const points = Array.from({ length: 11 }, (_, i) => interpolateGreatCircle(suva, apia, i / 10));
    for (let i = 1; i < points.length; i++) {
      expect(greatCircleDistanceKm(points[i - 1]!, points[i]!)).toBeLessThan(200);
    }
  });
});

describe('initialBearingDeg', () => {
  it.each([
    [prague, london],
    [london, prague],
    [suva, apia],
    [apia, suva],
    [apia, northPole],
  ])('is within 0..360 (%#)', (a, b) => {
    const bearing = initialBearingDeg(a, b);
    expect(bearing).toBeGreaterThanOrEqual(0);
    expect(bearing).toBeLessThan(360);
  });

  it('gives exact cardinal bearings on simple cases', () => {
    expect(initialBearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: 10 })).toBeCloseTo(90, 9);
    expect(initialBearingDeg({ lat: 0, lon: 0 }, { lat: 10, lon: 0 })).toBeCloseTo(0, 9);
    expect(initialBearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: -10 })).toBeCloseTo(270, 9);
  });

  it('points roughly west from Prague to London', () => {
    expect(initialBearingDeg(prague, london)).toBeGreaterThan(270);
    expect(initialBearingDeg(prague, london)).toBeLessThan(300);
  });

  it('is due south when leaving the North Pole and due north when heading to it', () => {
    expect(initialBearingDeg(northPole, kiritimati)).toBe(180);
    expect(initialBearingDeg(apia, northPole)).toBeCloseTo(0, 6);
  });
});

describe('densifyLeg', () => {
  it('keeps consecutive points at most 100 km apart and keeps both endpoints', () => {
    const points = densifyLeg(prague, suva);
    expect(points[0]).toEqual([prague.lon, prague.lat]);
    expect(points.at(-1)).toEqual([suva.lon, suva.lat]);
    for (let i = 1; i < points.length; i++) {
      const [lon1, lat1] = points[i - 1]!;
      const [lon2, lat2] = points[i]!;
      expect(
        greatCircleDistanceKm({ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 }),
      ).toBeLessThanOrEqual(100.001);
    }
  });

  it('follows the great circle, not a straight line in longitude/latitude', () => {
    // Prague -> Suva arcs far north of the straight lon/lat line; summed length matches.
    const points = densifyLeg(prague, suva);
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const [lon1, lat1] = points[i - 1]!;
      const [lon2, lat2] = points[i]!;
      length += greatCircleDistanceKm({ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 });
    }
    expect(length).toBeCloseTo(greatCircleDistanceKm(prague, suva), 0);
    const [midLon, midLat] = points[Math.floor(points.length / 2)]!;
    const mid = interpolateGreatCircle(prague, suva, 0.5);
    expect(greatCircleDistanceKm({ lat: midLat, lon: midLon }, mid)).toBeLessThan(100);
  });

  it('honours a custom step', () => {
    const points = densifyLeg(prague, london, 10);
    expect(points.length).toBeGreaterThanOrEqual(Math.ceil(1035 / 10) + 1);
  });

  it('returns both endpoints for a zero-length leg', () => {
    expect(densifyLeg(prague, prague)).toEqual([
      [prague.lon, prague.lat],
      [prague.lon, prague.lat],
    ]);
  });
});

describe('unwrapLongitudes', () => {
  it('continues eastward across the antimeridian (Fiji 178 -> Samoa -172 becomes 188)', () => {
    const path: LngLat[] = [
      [178, -18],
      [-172, -14],
    ];
    expect(unwrapLongitudes(path)).toEqual([
      [178, -18],
      [188, -14],
    ]);
  });

  it('continues westward across the antimeridian (Samoa -172 -> Fiji 178 becomes -182)', () => {
    const path: LngLat[] = [
      [-172, -14],
      [178, -18],
    ];
    expect(unwrapLongitudes(path)).toEqual([
      [-172, -14],
      [-182, -18],
    ]);
  });

  it('keeps consecutive longitude steps within 180 degrees over multiple crossings', () => {
    const path: LngLat[] = [
      [170, 0],
      [-170, 0],
      [175, 0],
      [-175, 0],
      [10, 0],
    ];
    const out = unwrapLongitudes(path);
    for (let i = 1; i < out.length; i++) {
      expect(Math.abs(out[i]![0] - out[i - 1]![0])).toBeLessThanOrEqual(180);
    }
    expect(out.map(([, lat]) => lat)).toEqual(path.map(([, lat]) => lat));
  });

  it('keeps non-wrapping longitudes bit-for-bit and leaves exact ±180° steps as given', () => {
    const path: LngLat[] = [
      [0.1, 0],
      [0.3, 0],
      [10, 0],
      [190, 0],
      [10, 0],
    ];
    expect(unwrapLongitudes(path)).toEqual(path);
  });

  it('does not mutate its input', () => {
    const path: LngLat[] = [
      [178, -18],
      [-172, -14],
    ];
    unwrapLongitudes(path);
    expect(path[1]).toEqual([-172, -14]);
  });
});

describe('input validation', () => {
  it('rejects a NaN fraction on both the normal and the pole branch', () => {
    expect(() => interpolateGreatCircle(prague, london, Number.NaN)).toThrow(RangeError);
    expect(() => interpolateGreatCircle(northPole, kiritimati, Number.NaN)).toThrow(RangeError);
  });

  it('returns copies, not the input objects, at the endpoints', () => {
    expect(interpolateGreatCircle(prague, london, 0)).not.toBe(prague);
    expect(interpolateGreatCircle(prague, london, 1)).not.toBe(london);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('rejects densify step %s', (step) => {
    expect(() => densifyLeg(prague, london, step)).toThrow(RangeError);
  });

  it('rejects non-finite longitudes instead of looping forever', () => {
    expect(() =>
      unwrapLongitudes([
        [0, 0],
        [Number.POSITIVE_INFINITY, 0],
      ]),
    ).toThrow(RangeError);
    expect(() => unwrapLongitudes([[Number.NaN, 0]])).toThrow(RangeError);
  });

  it('unwraps huge but finite longitudes in constant time', () => {
    const [, second] = unwrapLongitudes([
      [0, 0],
      [1e20, 0],
    ]);
    expect(Math.abs(second![0])).toBeLessThanOrEqual(180);
  });
});
