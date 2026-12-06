import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { BASEMAP_SOURCE, buildStyle, SATELLITE_LAYER, SATELLITE_SOURCE } from './style.ts';

describe('buildStyle', () => {
  it('produces a valid style for the bundled style spec (no legacy filters)', () => {
    expect(validateStyleMin(buildStyle(DEFAULT_CONFIG))).toEqual([]);
  });

  it('takes tiles, glyphs and attribution from the runtime config', () => {
    const style = buildStyle({
      ...DEFAULT_CONFIG,
      tilesUrl: 'https://tiles.example/planet',
      glyphsUrl: 'https://tiles.example/fonts/{fontstack}/{range}.pbf',
      attribution: 'Example © OSM',
    });
    expect(style.glyphs).toBe('https://tiles.example/fonts/{fontstack}/{range}.pbf');
    expect(style.sources[BASEMAP_SOURCE]).toMatchObject({
      type: 'vector',
      url: 'https://tiles.example/planet',
      attribution: 'Example © OSM',
    });
  });

  it('adds the satellite imagery from the runtime config (004 FR-011, FR-013)', () => {
    const style = buildStyle({
      ...DEFAULT_CONFIG,
      imageryUrl: 'https://imagery.example/{z}/{x}/{y}.jpg',
      imageryAttribution: 'Example imagery',
      imageryMaxZoom: 19,
    });
    expect(style.sources[SATELLITE_SOURCE]).toEqual({
      type: 'raster',
      tiles: ['https://imagery.example/{z}/{x}/{y}.jpg'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Example imagery',
    });
  });

  it('starts with the satellite layer hidden, so the night map loads no imagery (004 FR-007)', () => {
    const layer = buildStyle(DEFAULT_CONFIG).layers.find((l) => l.id === SATELLITE_LAYER);
    expect(layer).toMatchObject({
      type: 'raster',
      source: SATELLITE_SOURCE,
      layout: { visibility: 'none' },
    });
  });

  it('draws the imagery over the dark land background and under water, borders and labels (004 FR-005, FR-016)', () => {
    const ids = buildStyle(DEFAULT_CONFIG).layers.map((l) => l.id);
    expect(ids.slice(0, 3)).toEqual(['land', SATELLITE_LAYER, 'water']);
    expect(ids.indexOf(SATELLITE_LAYER)).toBeLessThan(ids.indexOf('country-border'));
    expect(ids.indexOf(SATELLITE_LAYER)).toBeLessThan(ids.indexOf('country-label'));
  });
});
