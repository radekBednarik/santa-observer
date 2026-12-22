// On-screen size of the 3D sleigh team (FR-004, research R4): about 1.5 x the flat sleigh at the
// start zoom, growing (slower than the map) when zoomed in, capped at a fifth of the screen.
export const BASE_PX = 48;
const BASE_ZOOM = 1.4;
/** Team growth per zoom level, as an exponent of 2 (the map's own is 1). */
export const GROWTH = 0.6;
/** Hover height above the surface, as a fraction of the team's length (specs/003 research R5). */
export const TEAM_ALTITUDE = 0.15;
/** MapLibre's tile size: the world is TILE_SIZE · 2^zoom pixels wide. */
const TILE_SIZE = 512;
/** MapLibre's latitude limit for the planet scale. */
const MAX_VALID_LATITUDE = 85.051129;

export interface Viewport {
  width: number;
  height: number;
}

/** Length of the whole team in CSS pixels. */
export function sizePx(zoom: number, viewport: Viewport): number {
  const cap = Math.max(BASE_PX, Math.min(viewport.width, viewport.height) / 5);
  const grown = BASE_PX * 2 ** (GROWTH * (zoom - BASE_ZOOM));
  return Math.min(cap, Math.max(BASE_PX, grown));
}

/** One team length at home, on the ground (specs/014 research R13): the home is map-sized. */
export const HOME_UNIT_KM = 20;
/** Smallest home, per team length: zoomed far out it stays a small, findable marker. */
export const HOME_MIN_UNIT_PX = 12;
/** Largest home: this share of the shorter screen side per team length (the camera stays out). */
const HOME_CAP = 0.36;
const EARTH_RADIUS_KM = 6371;

/**
 * Size of one team length at home (specs/014 FR-010), in CSS pixels: a real-world size, so the
 * home grows and shrinks exactly with the map; never below a small marker when zoomed far out,
 * never above about a third of the screen when zoomed far in. The parked team is drawn at this
 * size and grows (or shrinks) to its own size through the lift-off (sleighLayer.ts).
 */
export function homeSizePx(zoom: number, viewport: Viewport, centerLatDeg: number): number {
  const kmPerPx = pxToGlobeUnits(1, zoom, centerLatDeg) * EARTH_RADIUS_KM;
  const mapped = HOME_UNIT_KM / kmPerPx;
  const cap = HOME_CAP * Math.min(viewport.width, viewport.height);
  return Math.max(HOME_MIN_UNIT_PX, Math.min(cap, mapped));
}

/** CSS pixels → unit-sphere units (MapLibre getGlobeRadiusPixels / planetScaleAtLatitude). */
export function pxToGlobeUnits(px: number, zoom: number, centerLatDeg: number): number {
  const lat = Math.min(Math.abs(centerLatDeg), MAX_VALID_LATITUDE);
  const radiusPx = (TILE_SIZE * 2 ** zoom) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
  return px / radiusPx;
}

/** CSS pixels → mercator units (0..1 across the world). */
export function pxToMercatorUnits(px: number, zoom: number): number {
  return px / (TILE_SIZE * 2 ** zoom);
}
