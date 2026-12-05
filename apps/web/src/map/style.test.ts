import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { BASEMAP_SOURCE, buildStyle } from './style.ts';

describe('buildStyle', () => {
  it('produces a valid style for the bundled style spec (no legacy filters)', () => {
    expect(validateStyleMin(buildStyle(DEFAULT_CONFIG))).toEqual([]);
  });

  it('takes tiles, glyphs and attribution from the runtime config', () => {
    const style = buildStyle({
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
});
