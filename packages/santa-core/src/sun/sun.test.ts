import { describe, expect, it } from 'vitest';
import { daylight, daylightAt, sunElevationDeg, sunPosition } from './sun.ts';

/**
 * Reference values from Astronomy Engine 2.1.19 (VSOP87-based, arcsecond accuracy), generated
 * offline for specs/015 (research R1, R12); it is not a project dependency. Subsolar point:
 * apparent declination and (RA − GAST) for the geocentre. Rise/set: the sun's centre at 0°
 * altitude without refraction (`SearchAltitude`), the definition used by `sunElevationDeg`.
 */
const SUBSOLAR: readonly { iso: string; lat: number; lng: number }[] = [
  { iso: '2000-01-01T12:00:00Z', lat: -23.0336, lng: 0.8212 },
  { iso: '2003-07-15T06:30:00Z', lat: 21.5812, lng: 83.9753 },
  { iso: '2008-03-20T05:48:00Z', lat: 0, lng: 94.8661 },
  { iso: '2012-11-11T23:00:00Z', lat: -17.7286, lng: -168.9673 },
  { iso: '2017-08-21T18:25:00Z', lat: 11.862, lng: -95.4986 },
  { iso: '2020-02-29T00:00:00Z', lat: -7.8702, lng: -176.8669 },
  { iso: '2024-06-20T20:51:00Z', lat: 23.4378, lng: -132.3057 },
  { iso: '2026-03-20T14:46:00Z', lat: 0.0002, lng: -39.6507 },
  { iso: '2026-06-21T08:24:00Z', lat: 23.4386, lng: 54.4478 },
  { iso: '2026-09-23T00:05:00Z', lat: 0.0002, lng: 176.8866 },
  { iso: '2026-12-21T12:00:00Z', lat: -23.438, lng: -0.4839 },
  { iso: '2026-12-21T20:50:00Z', lat: -23.4369, lng: -132.9403 },
  { iso: '2026-12-24T22:00:00Z', lat: -23.4003, lng: -150.062 },
  { iso: '2031-05-05T03:15:00Z', lat: 16.1737, lng: 130.443 },
  { iso: '2045-10-31T16:40:00Z', lat: -14.3868, lng: -74.1123 },
  { iso: '2050-01-01T00:00:00Z', lat: -22.9953, lng: -179.1606 },
  { iso: '2063-04-01T09:09:00Z', lat: 4.6229, lng: 43.7181 },
  { iso: '2077-08-08T13:13:00Z', lat: 15.8398, lng: -16.8405 },
  { iso: '2088-12-31T23:59:00Z', lat: -22.9445, lng: -178.869 },
  { iso: '2099-06-30T12:00:00Z', lat: 23.1194, lng: 0.9887 },
];

const RISE_SET: readonly { name: string; lat: number; lng: number; rise: string; set: string }[] = [
  {
    name: 'Prague',
    lat: 50.0755,
    lng: 14.4378,
    rise: '2026-12-24T07:06:21.972Z',
    set: '2026-12-24T14:57:14.251Z',
  },
  {
    name: 'New York',
    lat: 40.7128,
    lng: -74.006,
    rise: '2026-12-24T12:23:05.592Z',
    set: '2026-12-24T21:28:17.832Z',
  },
  {
    name: 'Tokyo',
    lat: 35.6762,
    lng: 139.6503,
    rise: '2026-12-23T21:53:08.997Z',
    set: '2026-12-24T07:28:23.420Z',
  },
  {
    name: 'Sydney',
    lat: -33.8688,
    lng: 151.2093,
    rise: '2026-12-23T18:46:45.364Z',
    set: '2026-12-24T09:02:13.250Z',
  },
  {
    name: 'Nairobi',
    lat: -1.2921,
    lng: 36.8219,
    rise: '2026-12-24T03:29:51.595Z',
    set: '2026-12-24T15:34:33.756Z',
  },
  {
    name: 'Reykjavik',
    lat: 64.1466,
    lng: -21.9426,
    rise: '2026-12-24T11:40:37.985Z',
    set: '2026-12-24T15:14:08.292Z',
  },
  {
    name: 'Honolulu',
    lat: 21.3069,
    lng: -157.8583,
    rise: '2026-12-24T17:09:58.818Z',
    set: '2026-12-25T03:52:26.512Z',
  },
  {
    name: 'Buenos Aires',
    lat: -34.6037,
    lng: -58.3816,
    rise: '2026-12-24T08:43:29.527Z',
    set: '2026-12-24T23:02:46.685Z',
  },
  {
    name: 'Delhi',
    lat: 28.6139,
    lng: 77.209,
    rise: '2026-12-24T01:45:11.042Z',
    set: '2026-12-24T11:56:03.214Z',
  },
  {
    name: 'Anchorage',
    lat: 61.2181,
    lng: -149.9003,
    rise: '2026-12-24T19:27:17.508Z',
    set: '2026-12-25T00:31:29.724Z',
  },
];

const MINUTE = 60_000;
const lngDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The instant within ±1 h of `guess` where the elevation crosses 0 in the given direction. */
function crossing(lat: number, lng: number, guess: number, rising: boolean): number {
  const elevation = (t: number) => sunElevationDeg(sunPosition(t), lat, lng);
  let lo = guess - 60 * MINUTE;
  let hi = guess + 60 * MINUTE;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const above = elevation(mid) > 0;
    if (above === rising) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

describe('sunPosition (specs/015 FR-001, SC-001)', () => {
  it.each(SUBSOLAR)('puts the subsolar point within 0.1° of the reference at $iso', (ref) => {
    const sun = sunPosition(Date.parse(ref.iso));
    expect(Math.abs(sun.lat - ref.lat)).toBeLessThan(0.1);
    expect(lngDiff(sun.lng, ref.lng)).toBeLessThan(0.1);
  });

  it('keeps the latitude within the tropics and the longitude in (−180, 180]', () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 37 * 3_600_000) {
      const sun = sunPosition(t);
      expect(Math.abs(sun.lat)).toBeLessThanOrEqual(23.5);
      expect(sun.lng).toBeGreaterThan(-180);
      expect(sun.lng).toBeLessThanOrEqual(180);
    }
  });

  it("gives the unit vector in MapLibre's globe frame", () => {
    const sun = sunPosition(Date.parse('2026-12-24T22:00:00Z'));
    const rad = Math.PI / 180;
    const [x, y, z] = sun.vector;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 12);
    expect(x).toBeCloseTo(Math.sin(sun.lng * rad) * Math.cos(sun.lat * rad), 12);
    expect(y).toBeCloseTo(Math.sin(sun.lat * rad), 12);
    expect(z).toBeCloseTo(Math.cos(sun.lng * rad) * Math.cos(sun.lat * rad), 12);
  });

  it('moves the subsolar point about 15° west per hour (SC-003)', () => {
    const t = Date.parse('2026-12-24T18:00:00Z');
    const moved = sunPosition(t).lng - sunPosition(t + 3_600_000).lng;
    expect(moved).toBeGreaterThan(14.9);
    expect(moved).toBeLessThan(15.1);
  });
});

describe('sunElevationDeg', () => {
  const sun = sunPosition(Date.parse('2026-12-21T12:00:00Z'));

  it('is 90° at the subsolar point and −90° at its antipode', () => {
    expect(sunElevationDeg(sun, sun.lat, sun.lng)).toBeCloseTo(90, 6);
    expect(sunElevationDeg(sun, -sun.lat, sun.lng + 180)).toBeCloseTo(-90, 6);
  });

  it('puts the North Pole in polar night and the South Pole in polar day at the solstice', () => {
    expect(sunElevationDeg(sun, 90, 0)).toBeCloseTo(-23.44, 1);
    expect(sunElevationDeg(sun, -90, 0)).toBeCloseTo(23.44, 1);
  });

  it.each(RISE_SET)('finds sunrise and sunset in $name within 1 minute', (ref) => {
    const rise = Date.parse(ref.rise);
    const set = Date.parse(ref.set);
    expect(Math.abs(crossing(ref.lat, ref.lng, rise, true) - rise)).toBeLessThan(MINUTE);
    expect(Math.abs(crossing(ref.lat, ref.lng, set, false) - set)).toBeLessThan(MINUTE);
  });
});

describe('daylight (specs/015 FR-005, research R2)', () => {
  it('is full day at or above the horizon and full night at or below −18°', () => {
    expect(daylight(0)).toBe(1);
    expect(daylight(45)).toBe(1);
    expect(daylight(-18)).toBe(0);
    expect(daylight(-60)).toBe(0);
  });

  it('fades smoothly and monotonically through twilight', () => {
    expect(daylight(-9)).toBeCloseTo(0.5, 12);
    let previous = 1;
    for (let e = 0; e >= -18; e -= 0.5) {
      const value = daylight(e);
      expect(value).toBeLessThanOrEqual(previous);
      previous = value;
    }
    // Smoothstep: flat at both ends, so the fade has no visible edge.
    expect(1 - daylight(-0.1)).toBeLessThan(0.001);
    expect(daylight(-17.9)).toBeLessThan(0.001);
  });

  it('daylightAt combines the elevation and the curve', () => {
    const sun = sunPosition(Date.parse('2026-12-21T12:00:00Z'));
    expect(daylightAt(sun, sun.lat, sun.lng)).toBe(1);
    expect(daylightAt(sun, 90, 0)).toBe(0);
    expect(daylightAt(sun, 0, 95)).toBeCloseTo(daylight(sunElevationDeg(sun, 0, 95)), 12);
  });
});
