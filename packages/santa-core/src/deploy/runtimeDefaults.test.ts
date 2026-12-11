import { describe, expect, it } from 'vitest';
import { RUNTIME_DEFAULTS, RUNTIME_SETTING_NAMES } from './runtimeDefaults.ts';

describe('RUNTIME_DEFAULTS', () => {
  it('names every runtime setting once, in the configuration order', () => {
    expect(RUNTIME_SETTING_NAMES).toEqual([
      'TILES_URL',
      'GLYPHS_URL',
      'MAP_ATTRIBUTION',
      'IMAGERY_URL',
      'IMAGERY_ATTRIBUTION',
      'IMAGERY_MAX_ZOOM',
      'NIGHT_LIGHTS_URL',
      'NIGHT_LIGHTS_ATTRIBUTION',
      'MAP_CONNECT_SRC',
    ]);
    expect(Object.keys(RUNTIME_DEFAULTS)).toEqual(RUNTIME_SETTING_NAMES);
  });

  it('holds the free, key-less defaults of the Pi deployment', () => {
    expect(RUNTIME_DEFAULTS.TILES_URL).toBe('https://tiles.openfreemap.org/planet');
    expect(RUNTIME_DEFAULTS.IMAGERY_MAX_ZOOM).toBe('14');
    // Empty: the client uses its bundled city lights (specs/015).
    expect(RUNTIME_DEFAULTS.NIGHT_LIGHTS_URL).toBe('');
    expect(RUNTIME_DEFAULTS.NIGHT_LIGHTS_ATTRIBUTION).toBe('');
    expect(RUNTIME_DEFAULTS.MAP_CONNECT_SRC).toBe(
      'https://tiles.openfreemap.org https://tiles.maps.eox.at',
    );
  });

  it('cannot be changed at run time', () => {
    expect(Object.isFrozen(RUNTIME_DEFAULTS)).toBe(true);
  });
});
