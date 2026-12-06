import { describe, expect, it } from 'vitest';
import {
  bankRollRad,
  blendMatrices,
  globeModelMatrix,
  isAboveHorizon,
  MAX_MERCATOR_LAT,
  mercatorModelMatrix,
  mercatorX,
  mercatorY,
  multiply,
  surfaceFrame,
  transformPoint,
  wrapMercatorX,
  type Mat4,
  type Vec3,
} from './placement.ts';

const close = (actual: readonly number[], expected: readonly number[], digits = 9) => {
  expect(actual.length).toBe(expected.length);
  actual.forEach((value, i) => {
    expect(value).toBeCloseTo(expected[i] ?? Number.NaN, digits);
  });
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: Vec3) => Math.sqrt(dot(a, a));
const unit = (a: Vec3): Vec3 => {
  const n = norm(a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const det3 = (matrix: Mat4) => {
  const m = (i: number) => matrix[i] ?? Number.NaN;
  return (
    m(0) * (m(5) * m(10) - m(6) * m(9)) -
    m(4) * (m(1) * m(10) - m(2) * m(9)) +
    m(8) * (m(1) * m(6) - m(2) * m(5))
  );
};
const identity: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe('surfaceFrame (MapLibre unit sphere: x = sin(lng)cos(lat), y = sin(lat), z = cos(lng)cos(lat))', () => {
  it('matches MapLibre at lng 0, lat 0: up +z, east +x, north +y', () => {
    const f = surfaceFrame(0, 0);
    close(f.up, [0, 0, 1]);
    close(f.east, [1, 0, 0]);
    close(f.north, [0, 1, 0]);
  });

  it('is orthonormal and right-handed (east × north = up) everywhere, poles included', () => {
    for (const [lng, lat] of [
      [10, 50],
      [-120, -33],
      [179.99, 64],
      [0, 90],
      [45, -90],
      [-180, 89.999],
    ] as const) {
      const { up, east, north } = surfaceFrame(lng, lat);
      for (const v of [up, east, north]) {
        expect(norm(v)).toBeCloseTo(1, 12);
        v.forEach((c) => {
          expect(Number.isFinite(c)).toBe(true);
        });
      }
      expect(dot(up, east)).toBeCloseTo(0, 12);
      expect(dot(up, north)).toBeCloseTo(0, 12);
      expect(dot(east, north)).toBeCloseTo(0, 12);
      const cross: Vec3 = [
        east[1] * north[2] - east[2] * north[1],
        east[2] * north[0] - east[0] * north[2],
        east[0] * north[1] - east[1] * north[0],
      ];
      close(cross, up);
    }
  });
});

describe('globeModelMatrix (model: +Z forward, +Y up, +X left)', () => {
  const scale = 0.01;
  const altitude = 0.002;

  it('puts the model origin above Santa at the given altitude', () => {
    const m = globeModelMatrix(20, 45, 0, scale, altitude);
    const origin = transformPoint(m, [0, 0, 0]);
    close(
      origin,
      surfaceFrame(20, 45).up.map((c) => c * (1 + altitude)),
    );
  });

  it.each([
    [0, 'north'],
    [90, 'east'],
    [180, 'south'],
    [270, 'west'],
  ] as const)('points forward (+Z) along heading %i° (%s)', (heading, _direction) => {
    const lng = 30;
    const lat = 40;
    const m = globeModelMatrix(lng, lat, heading, scale, altitude);
    const forward = unit(sub(transformPoint(m, [0, 0, 1]), transformPoint(m, [0, 0, 0])));
    const { east, north } = surfaceFrame(lng, lat);
    const rad = (heading * Math.PI) / 180;
    const expected: Vec3 = [
      Math.cos(rad) * north[0] + Math.sin(rad) * east[0],
      Math.cos(rad) * north[1] + Math.sin(rad) * east[1],
      Math.cos(rad) * north[2] + Math.sin(rad) * east[2],
    ];
    close(forward, unit(expected));
  });

  it('keeps +Y up, +X on the left of the direction of travel, and is not mirrored', () => {
    const m = globeModelMatrix(-75, 10, 90, scale, altitude); // flying east
    const o = transformPoint(m, [0, 0, 0]);
    const { up, north } = surfaceFrame(-75, 10);
    close(unit(sub(transformPoint(m, [0, 1, 0]), o)), up);
    close(unit(sub(transformPoint(m, [1, 0, 0]), o)), north); // left of east is north
    expect(det3(m)).toBeGreaterThan(0);
  });

  it('scales model units uniformly', () => {
    const m = globeModelMatrix(0, 0, 33, scale, altitude);
    const o = transformPoint(m, [0, 0, 0]);
    for (const axis of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as Vec3[]) {
      expect(norm(sub(transformPoint(m, axis), o))).toBeCloseTo(scale, 12);
    }
  });

  it('is continuous across the date line', () => {
    const a = globeModelMatrix(179.999, 10, 90, scale, altitude);
    const b = globeModelMatrix(-179.999, 10, 90, scale, altitude);
    close(a, b, 4);
  });

  it('has no NaN at the poles', () => {
    for (const lat of [90, -90]) {
      globeModelMatrix(0, lat, 180, scale, altitude).forEach((c) => {
        expect(Number.isFinite(c)).toBe(true);
      });
    }
  });
});

describe('mercator placement', () => {
  it('converts longitude and latitude like MapLibre', () => {
    expect(mercatorX(-180)).toBeCloseTo(0, 12);
    expect(mercatorX(0)).toBeCloseTo(0.5, 12);
    expect(mercatorY(0)).toBeCloseTo(0.5, 12);
    expect(mercatorY(MAX_MERCATOR_LAT)).toBeCloseTo(0, 6);
  });

  it('moves x to the world copy nearest the camera centre', () => {
    expect(wrapMercatorX(0.999, 0.001)).toBeCloseTo(-0.001, 12);
    expect(wrapMercatorX(0.001, 0.999)).toBeCloseTo(1.001, 12);
    expect(wrapMercatorX(0.4, 0.5)).toBeCloseTo(0.4, 12);
  });

  it('places the origin at Santa, +Z along the heading, +Y up (mercator z is up, y is south)', () => {
    const m = mercatorModelMatrix(0, 0, 0, 0.5, 0.01, 0.002);
    close(transformPoint(m, [0, 0, 0]), [0.5, 0.5, 0.002]);
    close(sub(transformPoint(m, [0, 0, 1]), transformPoint(m, [0, 0, 0])), [0, -0.01, 0]); // north
    close(sub(transformPoint(m, [0, 1, 0]), transformPoint(m, [0, 0, 0])), [0, 0, 0.01]); // up
    close(sub(transformPoint(m, [1, 0, 0]), transformPoint(m, [0, 0, 0])), [-0.01, 0, 0]); // left = west
  });

  it('clamps the poles so the matrix stays finite', () => {
    mercatorModelMatrix(0, 90, 0, 0.5, 0.01, 0.002).forEach((c) => {
      expect(Number.isFinite(c)).toBe(true);
    });
  });
});

describe('blendMatrices (MapLibre: clip = mix(fallback, globe, transition))', () => {
  const a: Mat4 = identity.map((v) => v * 2);
  const b: Mat4 = identity.map((v) => v * 4);

  it('returns the mercator matrix at 0 and the globe matrix at 1', () => {
    close(blendMatrices(a, b, 1), a);
    close(blendMatrices(a, b, 0), b);
  });

  it('mixes linearly in between', () => {
    close(
      blendMatrices(a, b, 0.25),
      identity.map((v) => v * 3.5),
    );
  });
});

describe('multiply', () => {
  it('composes column-major matrices (a · b applies b first)', () => {
    const translate: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1];
    const scale2: Mat4 = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1];
    close(transformPoint(multiply(translate, scale2), [1, 0, 0]), [7, 0, 0]);
  });
});

describe('isAboveHorizon (MapLibre clipping plane: visible when dot(p, n) + d > 0)', () => {
  it('is visible in front of the plane and hidden behind it', () => {
    expect(isAboveHorizon([0, 0, 1], [0, 0, 1, -0.2])).toBe(true);
    expect(isAboveHorizon([0, 0, -1], [0, 0, 1, -0.2])).toBe(false);
  });
});

describe('bankRollRad (specs/006: lean into the turn)', () => {
  // Up axis after rolling about +Z (forward) by φ: (-sin φ, cos φ, 0); +X is the team's left.
  const upAfter = (bankDeg: number) => {
    const roll = bankRollRad(bankDeg);
    return [-Math.sin(roll), Math.cos(roll), 0] as const;
  };

  it('leans right (towards -X) in a right turn and left in a left turn', () => {
    expect(upAfter(15)[0]).toBeLessThan(0);
    expect(upAfter(-15)[0]).toBeGreaterThan(0);
  });

  it('tilts by the bank angle and is level without bank', () => {
    expect(Math.acos(upAfter(15)[1]) / (Math.PI / 180)).toBeCloseTo(15, 9);
    expect(bankRollRad(0)).toBe(0);
  });
});
