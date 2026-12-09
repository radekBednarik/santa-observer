import { describe, expect, it } from 'vitest';
import { sunPosition } from '@santa/core';
import { lightPositionForSun } from './atmosphere.ts';

type V = [number, number, number];
const RAD = Math.PI / 180;

/** MapLibre's sphericalToCartesian (util.ts). */
function sphericalToCartesian([r, azimuthal, polar]: readonly number[]): V {
  const a = ((azimuthal ?? 0) + 90) * RAD;
  const p = (polar ?? 0) * RAD;
  return [
    (r ?? 0) * Math.cos(a) * Math.sin(p),
    (r ?? 0) * Math.sin(a) * Math.sin(p),
    (r ?? 0) * Math.cos(p),
  ];
}

// gl-matrix rotations, applied to a vector.
const rotX = ([x, y, z]: V, t: number): V => [
  x,
  y * Math.cos(t) - z * Math.sin(t),
  y * Math.sin(t) + z * Math.cos(t),
];
const rotY = ([x, y, z]: V, t: number): V => [
  x * Math.cos(t) + z * Math.sin(t),
  y,
  -x * Math.sin(t) + z * Math.cos(t),
];
const rotZ = ([x, y, z]: V, t: number): V => [
  x * Math.cos(t) - y * Math.sin(t),
  x * Math.sin(t) + y * Math.cos(t),
  z,
];

interface Camera {
  lat: number;
  lng: number;
  bearing: number;
  pitch: number;
  roll: number;
}

/**
 * MapLibre's getSunPos (draw_sky.ts) for `anchor: 'map'`: lightMat = Rz(roll) · Rx(−pitch) ·
 * Rz(bearing) · Rx(lat) · Ry(−lng), applied to −sphericalToCartesian(position).
 */
function getSunPos(position: readonly number[], camera: Camera): V {
  const [x, y, z] = sphericalToCartesian(position);
  // The atmosphere normalises it (pSun = normalize(pSun)): only the direction counts.
  const length = Math.hypot(x, y, z);
  let v: V = [-x / length, -y / length, -z / length];
  v = rotY(v, -camera.lng * RAD);
  v = rotX(v, camera.lat * RAD);
  v = rotZ(v, camera.bearing * RAD);
  v = rotX(v, -camera.pitch * RAD);
  return rotZ(v, camera.roll * RAD);
}

const close = (a: V, b: V) => {
  a.forEach((value, i) => {
    expect(value).toBeCloseTo(b[i] ?? NaN, 6);
  });
};

describe('lightPositionForSun (specs/015 FR-017, research R9)', () => {
  const sun = sunPosition(Date.parse('2026-12-24T22:00:00Z'));
  const flat = { bearing: 0, pitch: 0, roll: 0 };

  it("puts the halo's sun straight behind the camera over the subsolar point", () => {
    const sunPos = getSunPos(lightPositionForSun(sun), { lat: sun.lat, lng: sun.lng, ...flat });
    close(sunPos, [0, 0, 1]);
  });

  it('puts it straight ahead over the antipode', () => {
    const at = { lat: -sun.lat, lng: sun.lng + 180, ...flat };
    close(getSunPos(lightPositionForSun(sun), at), [0, 0, -1]);
  });

  it('keeps it fixed to the globe for any camera', () => {
    const cameras: Camera[] = [
      { lat: 50, lng: 14, bearing: 30, pitch: 45, roll: 0 },
      { lat: 89, lng: -120, bearing: -170, pitch: 60, roll: 5 },
      { lat: -33, lng: 151, bearing: 90, pitch: 0, roll: 0 },
    ];
    for (const camera of cameras) {
      // The globe-frame sun vector seen through the same camera rotation.
      let expected: V = [...sun.vector];
      expected = rotY(expected, -camera.lng * RAD);
      expected = rotX(expected, camera.lat * RAD);
      expected = rotZ(expected, camera.bearing * RAD);
      expected = rotX(expected, -camera.pitch * RAD);
      expected = rotZ(expected, camera.roll * RAD);
      close(getSunPos(lightPositionForSun(sun), camera), expected);
    }
  });

  it('gives a style-valid position: polar 0-180', () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 97 * 3_600_000) {
      const [r, azimuthal, polar] = lightPositionForSun(sunPosition(t));
      expect(r).toBeGreaterThan(0);
      expect(Number.isFinite(azimuthal)).toBe(true);
      expect(polar).toBeGreaterThanOrEqual(0);
      expect(polar).toBeLessThanOrEqual(180);
    }
  });

  it('never jumps by a turn between ticks, so the style transition takes the short way', () => {
    // MapLibre blends light positions number by number (300 ms): a 359.9 -> 0.1 step would spin
    // the halo round the globe. Midnight and noon UTC are where a wrapped azimuth would jump.
    let previous = lightPositionForSun(sunPosition(Date.parse('2026-12-24T11:00:00Z')))[1];
    for (
      let t = Date.parse('2026-12-24T11:00:00Z');
      t <= Date.parse('2026-12-25T13:00:00Z');
      t += 60_000
    ) {
      const azimuthal = lightPositionForSun(sunPosition(t), previous)[1];
      expect(Math.abs(azimuthal - previous)).toBeLessThan(1);
      previous = azimuthal;
    }
  });

  it('stays on the same direction whichever turn it is given', () => {
    const near = lightPositionForSun(sun, 1000);
    const plain = lightPositionForSun(sun);
    expect(Math.abs(near[1] - 1000)).toBeLessThanOrEqual(180);
    expect((((near[1] - plain[1]) % 360) + 360) % 360).toBeCloseTo(0, 9);
    close(getSunPos(near, { lat: sun.lat, lng: sun.lng, ...flat }), [0, 0, 1]);
  });
});
