// Night map / satellite switch on the single map (specs/004 research R2). Only layer visibility
// and a few paint values change: no setStyle, so the journey layers, the 3D sleigh layer and the
// camera stay as they are (FR-004).
import type { Basemap } from '@santa/core';
import type { Quality } from './quality.ts';
import { NIGHT_OVERLAY_PAINT, SATELLITE_LAYER } from './style.ts';
import { applyPlacePaint } from './placeLayers.ts';

export interface BasemapMap {
  /** Place names (specs/020) arrive after the style: their layers may not exist yet. */
  getLayer(id: string): unknown;
  setLayoutProperty(layer: string, name: string, value: unknown): unknown;
  setPaintProperty(layer: string, name: string, value: unknown): unknown;
}

type Visibility = 'visible' | 'none';

export interface LayerPlan {
  visibility: Visibility;
  paint?: Readonly<Record<string, unknown>>;
}

type OverlayPaint = { readonly [Id in keyof typeof NIGHT_OVERLAY_PAINT]: Record<string, unknown> };

/**
 * Over imagery, borders turn light and label halos get darker and wider so both stay legible on
 * bright desert, snow or cloud as well as on dark sea (FR-005). Same keys as the night paint.
 */
const SATELLITE_OVERLAY_PAINT = {
  'country-border': { 'line-color': '#f2f6ff', 'line-opacity': 0.7 },
  'country-label': { 'text-opacity': 0.9, 'text-halo-color': '#000814', 'text-halo-width': 1.6 },
  'city-label': { 'text-halo-color': '#000814', 'text-halo-width': 1.4 },
} satisfies OverlayPaint;

/** Visibility and paint per layer id for a basemap (pure; night equals the style's own values). */
export function basemapPlan(basemap: Basemap): Readonly<Record<string, LayerPlan>> {
  const satellite = basemap === 'satellite';
  const overlay: OverlayPaint = satellite ? SATELLITE_OVERLAY_PAINT : NIGHT_OVERLAY_PAINT;
  return {
    [SATELLITE_LAYER]: { visibility: satellite ? 'visible' : 'none' },
    water: { visibility: satellite ? 'none' : 'visible' },
    park: { visibility: satellite ? 'none' : 'visible' },
    'country-border': { visibility: 'visible', paint: overlay['country-border'] },
    'country-label': { visibility: 'visible', paint: overlay['country-label'] },
    'city-label': { visibility: 'visible', paint: overlay['city-label'] },
  };
}

/** Apply a basemap to the map. Idempotent: the last call wins. */
export function applyBasemap(map: BasemapMap, basemap: Basemap): void {
  for (const [id, { visibility, paint }] of Object.entries(basemapPlan(basemap))) {
    map.setLayoutProperty(id, 'visibility', visibility);
    for (const [name, value] of Object.entries(paint ?? {})) {
      map.setPaintProperty(id, name, value);
    }
  }
  // The place names stay legible on both basemaps (specs/020 FR-012).
  applyPlacePaint(map, basemap);
}

/** MapLibre's default raster fade-in (ms). */
const DEFAULT_RASTER_FADE_MS = 300;

/** Imagery tiles fade in only in high quality: low quality adds no animation (spec Edge Cases). */
export function imageryFadeMs(quality: Quality): number {
  return quality === 'low' ? 0 : DEFAULT_RASTER_FADE_MS;
}
