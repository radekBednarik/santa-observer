// Where the 3D gifts on visited cities are drawn (specs/011 US1, research R2). Pure maths: each
// gift stands on its city (base on the surface, +Y up), sized in screen pixels like the sleigh,
// and is placed with the same globe / mercator blend as the sleigh model. The result is a full
// model-to-clip matrix per gift, written straight into an instance buffer without allocating.
import {
  isAboveHorizon,
  mercatorX,
  mercatorY,
  surfaceFrame,
  wrapMercatorX,
  type Vec3,
  type Vec4,
} from './placement.ts';
import { pxToGlobeUnits, pxToMercatorUnits, sizePx, type Viewport } from './size.ts';

/** Gift edge as a share of the sleigh team's length, and its smallest size in CSS px. */
const GIFT_SHARE = 0.1;
const MIN_GIFT_PX = 6;

/** Edge length of a city's gift in CSS pixels (FR-006): always smaller than the sleigh. */
export function giftSizePx(zoom: number, viewport: Viewport): number {
  return Math.max(MIN_GIFT_PX, GIFT_SHARE * sizePx(zoom, viewport));
}

export interface GiftFrame {
  zoom: number;
  centerLat: number;
  centerLng: number;
  /** Gift edge in CSS px (giftSizePx). */
  sizePx: number;
  mainMatrix: ArrayLike<number>;
  fallbackMatrix: ArrayLike<number>;
  /** MapLibre's projectionTransition: 1 on the globe, 0 once it has turned into a flat map. */
  transition: number;
  clippingPlane: Vec4;
  /**
   * Clip-space depth (w) of the map centre, near Santa (`GiftPlacer.centreW`). Gifts nearer the
   * camera than this are shrunk by perspective, so none is drawn larger than the sleigh (FR-006).
   */
  referenceW?: number;
}

/** Any writable numeric buffer (a three.js instance attribute array). */
export interface MatrixBuffer {
  [index: number]: number;
}

export interface GiftPlacer {
  /**
   * Write gift `index`'s model-to-clip matrix (scaled by `scale`, e.g. a pop) into `out` at
   * `offset`. Returns false, writing nothing, when the gift is behind the globe.
   */
  place(index: number, frame: GiftFrame, scale: number, out: MatrixBuffer, offset: number): boolean;
  /** Clip-space w of the surface point at the map centre, for `GiftFrame.referenceW`. */
  centreW(frame: GiftFrame): number;
}

/** out = a · b for column-major 4×4 matrices; `out` must not alias a or b. */
function multiplyInto(out: Float64Array, a: ArrayLike<number>, b: ArrayLike<number>): void {
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      out[col * 4 + row] = sum;
    }
  }
}

/** Columns: left, up, forward (scaled), then the origin; heading north (left = -east). */
function setModel(model: Float64Array, east: Vec3, up: Vec3, north: Vec3, origin: Vec3, k: number) {
  model[0] = -east[0] * k;
  model[1] = -east[1] * k;
  model[2] = -east[2] * k;
  model[3] = 0;
  model[4] = up[0] * k;
  model[5] = up[1] * k;
  model[6] = up[2] * k;
  model[7] = 0;
  model[8] = north[0] * k;
  model[9] = north[1] * k;
  model[10] = north[2] * k;
  model[11] = 0;
  model[12] = origin[0];
  model[13] = origin[1];
  model[14] = origin[2];
  model[15] = 1;
}

const MERC_EAST: Vec3 = [1, 0, 0];
const MERC_UP: Vec3 = [0, 0, 1];
const MERC_NORTH: Vec3 = [0, -1, 0];

export function createGiftPlacer(points: readonly { lng: number; lat: number }[]): GiftPlacer {
  const frames = points.map(({ lng, lat }) => surfaceFrame(lng, lat));
  const mercator = points.map(({ lng, lat }) => [mercatorX(lng), mercatorY(lat)] as const);
  const model = new Float64Array(16);
  const globeClip = new Float64Array(16);
  const mercClip = new Float64Array(16);
  const origin: [number, number, number] = [0, 0, 0];

  const shrinkNear = (frame: GiftFrame, out: MatrixBuffer, offset: number) => {
    const w = out[offset + 15] ?? 0;
    const reference = frame.referenceW;
    if (reference === undefined || w <= 0 || w >= reference) return;
    const k = w / reference;
    for (let i = 0; i < 12; i++) out[offset + i] = (out[offset + i] ?? 0) * k;
  };
  const rowW = (m: ArrayLike<number>, x: number, y: number, z: number) =>
    (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0);

  const placeRaw = (
    index: number,
    frame: GiftFrame,
    scale: number,
    out: MatrixBuffer,
    offset: number,
  ): boolean => {
    const surface = frames[index];
    const merc = mercator[index];
    if (!surface || !merc) return false;
    const t = frame.transition;
    const mercScale = pxToMercatorUnits(frame.sizePx, frame.zoom) * scale;
    origin[0] = wrapMercatorX(merc[0], mercatorX(frame.centerLng));
    origin[1] = merc[1];
    origin[2] = 0;
    setModel(model, MERC_EAST, MERC_UP, MERC_NORTH, origin, mercScale);
    if (t <= 0) {
      multiplyInto(mercClip, frame.mainMatrix, model);
      for (let i = 0; i < 16; i++) out[offset + i] = mercClip[i] ?? 0;
      return true;
    }
    // On the globe, hidden like the other markers when behind the planet (FR-007).
    if (!isAboveHorizon(surface.up, frame.clippingPlane)) return false;
    multiplyInto(mercClip, frame.fallbackMatrix, model);
    const globeScale = pxToGlobeUnits(frame.sizePx, frame.zoom, frame.centerLat) * scale;
    setModel(model, surface.east, surface.up, surface.north, surface.up, globeScale);
    multiplyInto(globeClip, frame.mainMatrix, model);
    for (let i = 0; i < 16; i++) {
      const m = mercClip[i] ?? 0;
      out[offset + i] = m + ((globeClip[i] ?? 0) - m) * t;
    }
    return true;
  };

  return {
    centreW(frame) {
      const mx = mercatorX(frame.centerLng);
      const my = mercatorY(frame.centerLat);
      const t = frame.transition;
      if (t <= 0) return rowW(frame.mainMatrix, mx, my, 0);
      const { up } = surfaceFrame(frame.centerLng, frame.centerLat);
      const globe = rowW(frame.mainMatrix, up[0], up[1], up[2]);
      const merc = rowW(frame.fallbackMatrix, mx, my, 0);
      return merc + (globe - merc) * t;
    },
    place(index, frame, scale, out, offset) {
      const placed = placeRaw(index, frame, scale, out, offset);
      if (placed) shrinkNear(frame, out, offset);
      return placed;
    },
  };
}
