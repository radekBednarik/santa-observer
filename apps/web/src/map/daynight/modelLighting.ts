// How the 3D models are lit by the real sun (specs/015 FR-011, FR-012, research R8). Pure numbers;
// the sleigh layer copies them onto its three.js lights. The three.js scenes use model space as
// world space (+X left, +Y up, +Z forward, placement.ts), so the key light's direction is the sun
// expressed in those axes at the model's position and heading.
import type { SunPosition } from '@santa/core';
import { surfaceFrame } from '../model/placement.ts';

export type LitKind = 'team' | 'home';
type Vec3 = readonly [number, number, number];

export interface ModelLighting {
  /** Unit direction towards the sun in model space. */
  readonly keyDir: Vec3;
  readonly keyIntensity: number;
  readonly keyColor: number;
  readonly skyIntensity: number;
  readonly skyColor: number;
  readonly groundColor: number;
}

const RAD = Math.PI / 180;
const DAY_KEY = 1.6;
const DAY_SKY = 2.2;
/** Night sky light: the moonlit look of a flying team, and the cosy floor of the home (US4). */
const NIGHT_SKY: Record<LitKind, number> = { team: 0.9, home: 1.3 };
/** Low sun colour (sunrise/sunset). */
export const WARM_KEY = 0xffb46b;
export const MOONLIGHT_SKY = 0x9fb4e0;
const DAY_GROUND = 0x334466;
const NIGHT_GROUND = 0x1a2238;
/** Direct sunlight fades between these sun elevations (a model above the ground sees the sun a little longer). */
const KEY_OFF_DEG = -4;
const KEY_FULL_DEG = 6;
/** The key light is warm up to WARM_UNTIL and white from WHITE_FROM. */
const WARM_UNTIL_DEG = 2;
const WHITE_FROM_DEG = 15;

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Mix two 0xRRGGBB colours channel by channel (t = 0 → a, t = 1 → b). */
function mixHex(a: number, b: number, t: number): number {
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    out |= Math.round(ca + (cb - ca) * t) << shift;
  }
  return out;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Lighting for a model at (lat, lng) facing `headingDeg` (compass), for a sun position. */
export function modelLighting(
  sun: SunPosition,
  lat: number,
  lng: number,
  headingDeg: number,
  kind: LitKind,
): ModelLighting {
  const { up, east, north } = surfaceFrame(lng, lat);
  const h = headingDeg * RAD;
  const forward: Vec3 = [
    north[0] * Math.cos(h) + east[0] * Math.sin(h),
    north[1] * Math.cos(h) + east[1] * Math.sin(h),
    north[2] * Math.cos(h) + east[2] * Math.sin(h),
  ];
  const left: Vec3 = [
    north[0] * Math.sin(h) - east[0] * Math.cos(h),
    north[1] * Math.sin(h) - east[1] * Math.cos(h),
    north[2] * Math.sin(h) - east[2] * Math.cos(h),
  ];
  const s = sun.vector;
  const sinElevation = Math.max(-1, Math.min(1, dot(s, up)));
  const elevationDeg = Math.asin(sinElevation) / RAD;
  const raw: Vec3 = [dot(s, left), sinElevation, dot(s, forward)];
  const length = Math.hypot(...raw) || 1;

  const sunlit = smoothstep(KEY_OFF_DEG, KEY_FULL_DEG, elevationDeg);
  const whiteness = smoothstep(WARM_UNTIL_DEG, WHITE_FROM_DEG, elevationDeg);
  const nightSky = NIGHT_SKY[kind];
  return {
    keyDir: [raw[0] / length, raw[1] / length, raw[2] / length],
    keyIntensity: DAY_KEY * sunlit,
    keyColor: mixHex(WARM_KEY, 0xffffff, whiteness),
    skyIntensity: nightSky + (DAY_SKY - nightSky) * sunlit,
    skyColor: mixHex(MOONLIGHT_SKY, 0xffffff, sunlit),
    groundColor: mixHex(NIGHT_GROUND, DAY_GROUND, sunlit),
  };
}
