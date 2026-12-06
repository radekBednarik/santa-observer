// Night-themed basemap (MapLibre style spec v25) over OpenMapTiles-schema vector tiles.
import type { StyleSpecification } from 'maplibre-gl';
import type { AppConfig } from '../services/config.ts';

export const BASEMAP_SOURCE = 'basemap';
/** Satellite imagery (specs/004): hidden until the visitor picks the satellite basemap. */
export const SATELLITE_SOURCE = 'satellite';
export const SATELLITE_LAYER = 'satellite';
const FONT = ['Noto Sans Regular'];

const colors = {
  sky: '#06122b',
  ocean: '#0a1f44',
  land: '#16284a',
  park: '#1a3155',
  border: '#5f7bb0',
  label: '#e8f0ff',
  labelHalo: '#06122b',
};

/**
 * Overlay paint the night map sets and the satellite basemap changes (specs/004 basemap.ts).
 * Shared so that switching back to the night map restores exactly these values.
 */
export const NIGHT_OVERLAY_PAINT = {
  'country-border': { 'line-color': colors.border, 'line-opacity': 1 },
  'country-label': {
    'text-opacity': 0.7,
    'text-halo-color': colors.labelHalo,
    'text-halo-width': 1.2,
  },
  'city-label': { 'text-halo-color': colors.labelHalo, 'text-halo-width': 1 },
} as const;

export function buildStyle(config: AppConfig): StyleSpecification {
  return {
    version: 8,
    name: 'Santa Observer night',
    glyphs: config.glyphsUrl,
    sources: {
      [BASEMAP_SOURCE]: { type: 'vector', url: config.tilesUrl, attribution: config.attribution },
      // Credited only while its layer is visible: MapLibre lists the sources in use.
      [SATELLITE_SOURCE]: {
        type: 'raster',
        tiles: [config.imageryUrl],
        tileSize: 256,
        // Deeper zooms enlarge the finest tiles instead of requesting missing ones (FR-013).
        maxzoom: config.imageryMaxZoom,
        attribution: config.imageryAttribution,
      },
    },
    layers: [
      // Also the background under imagery that is loading or failed (004 FR-016).
      { id: 'land', type: 'background', paint: { 'background-color': colors.land } },
      {
        id: SATELLITE_LAYER,
        type: 'raster',
        source: SATELLITE_SOURCE,
        // Hidden layers request no tiles: night map visitors download no imagery.
        layout: { visibility: 'none' },
      },
      {
        id: 'water',
        type: 'fill',
        source: BASEMAP_SOURCE,
        'source-layer': 'water',
        paint: { 'fill-color': colors.ocean },
      },
      {
        id: 'park',
        type: 'fill',
        source: BASEMAP_SOURCE,
        'source-layer': 'park',
        minzoom: 5,
        paint: { 'fill-color': colors.park, 'fill-opacity': 0.6 },
      },
      {
        id: 'country-border',
        type: 'line',
        source: BASEMAP_SOURCE,
        'source-layer': 'boundary',
        filter: [
          'all',
          ['==', ['get', 'admin_level'], 2],
          ['!=', ['get', 'maritime'], 1],
          ['!=', ['get', 'disputed'], 1],
        ],
        paint: {
          ...NIGHT_OVERLAY_PAINT['country-border'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.2],
        },
      },
      {
        id: 'country-label',
        type: 'symbol',
        source: BASEMAP_SOURCE,
        'source-layer': 'place',
        minzoom: 2,
        maxzoom: 7,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 6, 14],
          'text-max-width': 8,
        },
        paint: { 'text-color': colors.label, ...NIGHT_OVERLAY_PAINT['country-label'] },
      },
      {
        id: 'city-label',
        type: 'symbol',
        source: BASEMAP_SOURCE,
        'source-layer': 'place',
        minzoom: 5,
        filter: ['==', ['get', 'class'], 'city'],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
          'text-font': FONT,
          'text-size': 12,
        },
        paint: { 'text-color': colors.label, ...NIGHT_OVERLAY_PAINT['city-label'] },
      },
    ],
  };
}

/** Background colour shown behind the globe (sky) and while tiles load. */
export const SKY_COLOR = colors.sky;
