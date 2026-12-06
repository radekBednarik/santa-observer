// On-screen size of the 3D sleigh team (FR-004, research R4): about 1.5 x the flat sleigh at the
// start zoom, growing (slower than the map) when zoomed in, capped at a fifth of the screen.
export const BASE_PX = 48;
const BASE_ZOOM = 1.4;
const GROWTH = 0.6;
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
