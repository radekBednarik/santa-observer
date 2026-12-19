import { describe, expect, it } from 'vitest';
import {
  applyMat3,
  cameraFromMatrix,
  invert4,
  multiply4,
  projectDirection,
  skyRotation,
  visibility,
  type Vec3,
} from './skyMath.ts';

const RAD = Math.PI / 180;
const celestial = (raDeg: number, decDeg: number): Vec3 => [
  Math.sin(raDeg * RAD) * Math.cos(decDeg * RAD),
  Math.sin(decDeg * RAD),
  Math.cos(raDeg * RAD) * Math.cos(decDeg * RAD),
];
const lngLat = (v: Vec3) => [Math.atan2(v[0], v[2]) / RAD, Math.asin(v[1]) / RAD];

/** Column-major perspective, as gl-matrix's perspective (clip z in −1…1). */
function perspective(fovYDeg: number, aspect: number, near: number, far: number): number[] {
  const f = 1 / Math.tan((fovYDeg * RAD) / 2);
  const nf = 1 / (near - far);
  return [
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) * nf,
    -1,
    0,
    0,
    2 * far * near * nf,
    0,
  ];
}

/** Column-major view matrix of a camera at `eye` looking at the origin with y up. */
function lookAtOrigin(eye: Vec3): number[] {
  const len = Math.hypot(...eye);
  const z: Vec3 = [eye[0] / len, eye[1] / len, eye[2] / len];
  const up: Vec3 = Math.abs(z[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  const xRaw: Vec3 = [
    up[1] * z[2] - up[2] * z[1],
    up[2] * z[0] - up[0] * z[2],
    up[0] * z[1] - up[1] * z[0],
  ];
  const xl = Math.hypot(...xRaw);
  const x: Vec3 = [xRaw[0] / xl, xRaw[1] / xl, xRaw[2] / xl];
  const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return [
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ];
}

/** A globe matrix with a scale, like MapLibre's (unit sphere → clip). */
const globeMatrix = (eye: Vec3, scale = 1) => {
  const model = [scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1];
  const scaledEye: Vec3 = [eye[0] * scale, eye[1] * scale, eye[2] * scale];
  return multiply4(
    multiply4(perspective(36, 1280 / 800, 0.1 * scale, 100 * scale), lookAtOrigin(scaledEye)),
    model,
  );
};

describe('skyRotation', () => {
  it('puts a star over longitude α − θ', () => {
    const v = applyMat3(skyRotation(100), celestial(130, 20));
    const [lng, lat] = lngLat(v);
    expect(lng).toBeCloseTo(30, 5);
    expect(lat).toBeCloseTo(20, 5);
  });

  it('turns the sky by 90° when the sidereal angle grows by 90°', () => {
    const star = celestial(101.287, -16.716);
    const a = lngLat(applyMat3(skyRotation(10), star))[0] ?? 0;
    const b = lngLat(applyMat3(skyRotation(100), star))[0] ?? 0;
    expect((((a - b) % 360) + 360) % 360).toBeCloseTo(90, 5);
  });

  it('keeps Polaris near the north pole at any angle', () => {
    for (const theta of [0, 77, 190, 300]) {
      expect(applyMat3(skyRotation(theta), celestial(37.955, 89.264))[1]).toBeGreaterThan(0.9999);
    }
  });
});

describe('invert4', () => {
  it('inverts a globe matrix', () => {
    const m = globeMatrix([0.3, 1.2, 2.8], 700);
    const identity = multiply4(m, invert4(m));
    identity.forEach((value, i) => {
      expect(value).toBeCloseTo(i % 5 === 0 ? 1 : 0, 6);
    });
  });

  it('refuses a singular matrix', () => {
    expect(() => invert4(new Array<number>(16).fill(0))).toThrow();
  });
});

describe('cameraFromMatrix', () => {
  it.each([1, 700])('recovers the camera centre in globe units (scale %d)', (scale) => {
    const camera = cameraFromMatrix(globeMatrix([0.5, 2, 2.4], scale));
    expect(camera[0]).toBeCloseTo(0.5, 5);
    expect(camera[1]).toBeCloseTo(2, 5);
    expect(camera[2]).toBeCloseTo(2.4, 5);
  });
});

describe('projectDirection', () => {
  const m = globeMatrix([0, 0, 3]);

  it('puts the direction the camera looks along at the centre of the screen', () => {
    const at = projectDirection(m, [0, 0, -1], 1280, 800);
    expect(at?.x).toBeCloseTo(640, 6);
    expect(at?.y).toBeCloseTo(400, 6);
  });

  it('puts an upward direction above the centre', () => {
    const at = projectDirection(m, [0, Math.sin(5 * RAD), -Math.cos(5 * RAD)], 1280, 800);
    expect(at?.x).toBeCloseTo(640, 6);
    expect(at?.y ?? 400).toBeLessThan(400);
  });

  it('gives nothing behind the camera', () => {
    expect(projectDirection(m, [0, 0, 1], 1280, 800)).toBeNull();
  });
});

describe('visibility', () => {
  // From 3 Earth radii away Earth covers asin(1/3) = 19.47° around the centre.
  const camera: Vec3 = [0, 0, 3];
  const towards = (offDeg: number): Vec3 => [Math.sin(offDeg * RAD), 0, -Math.cos(offDeg * RAD)];

  it('hides a star behind Earth', () => {
    expect(visibility(camera, towards(0))).toBe(0);
    expect(visibility(camera, towards(19))).toBe(0);
  });

  it('shows a star in open space', () => {
    expect(visibility(camera, towards(25))).toBe(1);
    expect(visibility(camera, [0, 1, 0])).toBe(1);
    expect(visibility(camera, [0, 0, 1])).toBe(1);
  });

  it('fades a star at the limb', () => {
    const atLimb = visibility(camera, towards(19.5));
    expect(atLimb).toBeGreaterThan(0);
    expect(atLimb).toBeLessThan(1);
  });
});
