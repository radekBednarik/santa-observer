// Where the stars are on screen (specs/023 research R4, R5). Stars are directions, not places:
// projected with the globe matrix and w = 0 (a point at infinity), turned about Earth's axis by
// the sidereal angle, and hidden by an analytic ray-sphere test against the camera centre. The
// sky layer's shaders do the same per star and per pixel; these functions feed them and the test
// hook, and are the tested reference for them.

export type Vec3 = readonly [number, number, number];
/** Column-major 3×3 (GLSL mat3 order). */
export type Mat3 = readonly number[];
/** Column-major 4×4 (GLSL mat4 order). */
export type Mat4 = ArrayLike<number>;

const RAD = Math.PI / 180;
/**
 * Closest approach (in Earth radii) over which a star fades out at the limb: about one pixel of
 * the limb at a whole-globe zoom, so there is no hard edge where the halo is off (low quality).
 */
export const LIMB_FADE = 0.004;

/**
 * Celestial → globe frame for a sidereal angle θ: a rotation about the polar (y) axis, so a star at
 * right ascension α is over longitude α − θ. Globe frame: x = sin λ cos φ, y = sin φ, z = cos λ cos φ.
 */
export function skyRotation(siderealDeg: number): Mat3 {
  const c = Math.cos(siderealDeg * RAD);
  const s = Math.sin(siderealDeg * RAD);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function applyMat3(m: Mat3, v: Vec3): [number, number, number] {
  const at = (i: number) => m[i] ?? 0;
  return [
    at(0) * v[0] + at(3) * v[1] + at(6) * v[2],
    at(1) * v[0] + at(4) * v[1] + at(7) * v[2],
    at(2) * v[0] + at(5) * v[1] + at(8) * v[2],
  ];
}

/** a · b for column-major 4×4 matrices. */
export function multiply4(a: Mat4, b: Mat4): number[] {
  const out = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** The inverse of a column-major 4×4 matrix (cofactors, in double precision). */
export function invert4(m: Mat4): number[] {
  const a = Array.from({ length: 16 }, (_, i) => m[i] ?? 0) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!Number.isFinite(det) || det === 0) throw new Error('Sky: the globe matrix is singular');
  const inv = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * inv,
    (a02 * b10 - a01 * b11 - a03 * b09) * inv,
    (a31 * b05 - a32 * b04 + a33 * b03) * inv,
    (a22 * b04 - a21 * b05 - a23 * b03) * inv,
    (a12 * b08 - a10 * b11 - a13 * b07) * inv,
    (a00 * b11 - a02 * b08 + a03 * b07) * inv,
    (a32 * b02 - a30 * b05 - a33 * b01) * inv,
    (a20 * b05 - a22 * b02 + a23 * b01) * inv,
    (a10 * b10 - a11 * b08 + a13 * b06) * inv,
    (a01 * b08 - a00 * b10 - a03 * b06) * inv,
    (a30 * b04 - a31 * b02 + a33 * b00) * inv,
    (a21 * b02 - a20 * b04 - a23 * b00) * inv,
    (a11 * b07 - a10 * b09 - a12 * b06) * inv,
    (a00 * b09 - a01 * b07 + a02 * b06) * inv,
    (a31 * b01 - a30 * b03 - a32 * b00) * inv,
    (a20 * b03 - a21 * b01 + a22 * b00) * inv,
  ];
}

/**
 * The camera centre in globe units (Earth radius 1). A perspective matrix sends the eye to clip
 * (0, 0, B, 0), so the eye is M⁻¹ · (0, 0, 1, 0), dehomogenised.
 */
export function cameraFromMatrix(m: Mat4, inverse: Mat4 = invert4(m)): [number, number, number] {
  const at = (i: number) => inverse[i] ?? 0;
  const w = at(11);
  return [at(8) / w, at(9) / w, at(10) / w];
}

/**
 * Where a direction (globe frame) is drawn, in CSS pixels from the top-left of a `width` ×
 * `height` map, or null if it is behind the camera.
 */
export function projectDirection(
  m: Mat4,
  d: Vec3,
  width: number,
  height: number,
): { x: number; y: number } | null {
  const at = (i: number) => m[i] ?? 0;
  const x = at(0) * d[0] + at(4) * d[1] + at(8) * d[2];
  const y = at(1) * d[0] + at(5) * d[1] + at(9) * d[2];
  const w = at(3) * d[0] + at(7) * d[1] + at(11) * d[2];
  if (w <= 0) return null;
  return { x: ((x / w + 1) / 2) * width, y: ((1 - y / w) / 2) * height };
}

/**
 * How much of a star in direction `d` (unit, globe frame) shows from `camera`: 0 behind Earth,
 * 1 in open space, a short fade at the limb (the shaders use the same formula).
 */
export function visibility(camera: Vec3, d: Vec3): number {
  const b = camera[0] * d[0] + camera[1] * d[1] + camera[2] * d[2];
  if (b >= 0) return 1;
  const distance2 = camera[0] ** 2 + camera[1] ** 2 + camera[2] ** 2;
  const closest = Math.sqrt(Math.max(0, distance2 - b * b));
  const x = Math.min(1, Math.max(0, (closest - 1) / LIMB_FADE));
  return x * x * (3 - 2 * x);
}
