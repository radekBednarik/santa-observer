// Where and how the 3D sleigh team is drawn (research R1, R5). Pure maths on plain arrays:
// matrices are column-major 4x4 (WebGL / three.js order), computed in float64.
//
// Model space: +Z is forward (the direction of travel), +Y is up, and so +X is the team's LEFT
// (a right-handed frame; with +X right the model would be drawn mirrored).
//
// MapLibre globe space is the unit sphere with x = sin(lng)cos(lat), y = sin(lat),
// z = cos(lng)cos(lat) (globe_utils.ts). Mercator space is MapLibre's custom-layer space: x east
// and y south in 0..1, z up in the same units.
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];
export type Mat4 = readonly number[];

const RAD = Math.PI / 180;
/** Web Mercator's latitude limit; beyond it mercator y is infinite. */
export const MAX_MERCATOR_LAT = 85.051129;

/**
 * Roll of the team about its forward axis (+Z) for a bank (specs/006 FR-011), in radians. A
 * positive bank (right turn) tips the up axis towards -X, the team's right: rotating (0, 1, 0)
 * about +Z by φ gives (-sin φ, cos φ, 0).
 */
export function bankRollRad(bankDeg: number): number {
  return bankDeg * RAD;
}

export interface SurfaceFrame {
  /** Point on the unit sphere, which is also the local up vector. */
  up: Vec3;
  east: Vec3;
  north: Vec3;
}

export function surfaceFrame(lngDeg: number, latDeg: number): SurfaceFrame {
  const lng = lngDeg * RAD;
  const lat = latDeg * RAD;
  const sinLng = Math.sin(lng);
  const cosLng = Math.cos(lng);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  return {
    up: [sinLng * cosLat, sinLat, cosLng * cosLat],
    // d/dlng normalised: defined at the poles too, so the frame never degenerates (FR-016).
    east: [cosLng, 0, -sinLng],
    north: [-sinLat * sinLng, cosLat, -sinLat * cosLng],
  };
}

/** Columns: model X (left), Y (up), Z (forward), scaled, then the translation. */
function fromAxes(left: Vec3, up: Vec3, forward: Vec3, origin: Vec3, scale: number): Mat4 {
  return [
    left[0] * scale,
    left[1] * scale,
    left[2] * scale,
    0,
    up[0] * scale,
    up[1] * scale,
    up[2] * scale,
    0,
    forward[0] * scale,
    forward[1] * scale,
    forward[2] * scale,
    0,
    origin[0],
    origin[1],
    origin[2],
    1,
  ];
}

const combine = (a: Vec3, ka: number, b: Vec3, kb: number): Vec3 => [
  a[0] * ka + b[0] * kb,
  a[1] * ka + b[1] * kb,
  a[2] * ka + b[2] * kb,
];

/**
 * Model → unit-sphere matrix. `headingDeg` is a compass heading (clockwise from north); `scale`
 * and `altitude` are in unit-sphere units (planet radius = 1).
 */
export function globeModelMatrix(
  lngDeg: number,
  latDeg: number,
  headingDeg: number,
  scale: number,
  altitude: number,
): Mat4 {
  const { up, east, north } = surfaceFrame(lngDeg, latDeg);
  const h = headingDeg * RAD;
  const forward = combine(north, Math.cos(h), east, Math.sin(h));
  const left = combine(east, -Math.cos(h), north, Math.sin(h));
  const origin: Vec3 = [up[0] * (1 + altitude), up[1] * (1 + altitude), up[2] * (1 + altitude)];
  return fromAxes(left, up, forward, origin, scale);
}

export const mercatorX = (lngDeg: number) => (180 + lngDeg) / 360;

export function mercatorY(latDeg: number): number {
  const lat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latDeg));
  return (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))) / 360;
}

/** The world copy of `x` nearest the camera centre `centerX` (date line at high zoom). */
export const wrapMercatorX = (x: number, centerX: number) => x + Math.round(centerX - x);

/**
 * Model → mercator matrix; `scale` and `altitude` in mercator units. Latitude is clamped to the
 * mercator range, so the matrix stays finite at the poles (it is weighted 0 there on the globe,
 * and 0 × Infinity would still be NaN).
 */
export function mercatorModelMatrix(
  lngDeg: number,
  latDeg: number,
  headingDeg: number,
  centerX: number,
  scale: number,
  altitude: number,
): Mat4 {
  const h = headingDeg * RAD;
  // East (1, 0, 0), north (0, -1, 0), up (0, 0, 1).
  const forward: Vec3 = [Math.sin(h), -Math.cos(h), 0];
  const left: Vec3 = [-Math.cos(h), -Math.sin(h), 0];
  const origin: Vec3 = [wrapMercatorX(mercatorX(lngDeg), centerX), mercatorY(latDeg), altitude];
  return fromAxes(left, [0, 0, 1], forward, origin, scale);
}

/** a · b (b is applied first). */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/**
 * MapLibre's 3D projection on the globe is `mix(fallback · mercatorPos, globe · spherePos, t)`
 * (interpolateProjectionFor3D). Both terms are linear in the model vertex, so blending the two
 * model-to-clip matrices gives exactly the same clip position.
 */
export function blendMatrices(globeClip: Mat4, mercatorClip: Mat4, transition: number): Mat4 {
  return globeClip.map((g, i) => {
    const m = mercatorClip[i] ?? 0;
    return m + (g - m) * transition;
  });
}

/** Apply a matrix to a point (w = 1); returns x, y, z without the perspective divide. */
export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  const at = (i: number) => m[i] ?? 0;
  return [
    at(0) * p[0] + at(4) * p[1] + at(8) * p[2] + at(12),
    at(1) * p[0] + at(5) * p[1] + at(9) * p[2] + at(13),
    at(2) * p[0] + at(6) * p[1] + at(10) * p[2] + at(14),
  ];
}

/** MapLibre's horizon test: a sphere point is on the visible side when dot(p, n) + d > 0. */
export function isAboveHorizon(point: Vec3, plane: Vec4): boolean {
  return point[0] * plane[0] + point[1] * plane[1] + point[2] * plane[2] + plane[3] > 0;
}
