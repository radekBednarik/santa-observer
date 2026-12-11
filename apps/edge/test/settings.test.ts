import { describe, expect, it } from 'vitest';
import { RUNTIME_DEFAULTS } from '@santa/core';
import { imageryOriginWarning, resolveSettings, validateSettings } from '../src/settings.ts';

describe('resolveSettings', () => {
  it('takes the shared defaults for absent variables', () => {
    expect(resolveSettings({})).toEqual(RUNTIME_DEFAULTS);
  });

  it('lets a present variable win, even an empty one', () => {
    const settings = resolveSettings({ IMAGERY_MAX_ZOOM: '12', MAP_ATTRIBUTION: '' });
    expect(settings.IMAGERY_MAX_ZOOM).toBe('12');
    expect(settings.MAP_ATTRIBUTION).toBe('');
    expect(settings.TILES_URL).toBe(RUNTIME_DEFAULTS.TILES_URL);
  });

  it('ignores non-string bindings such as ASSETS', () => {
    const settings = resolveSettings({ TILES_URL: 42 });
    expect(settings.TILES_URL).toBe(RUNTIME_DEFAULTS.TILES_URL);
  });
});

describe('validateSettings (the rules of docker/nginx/entrypoint.sh)', () => {
  it('accepts the defaults', () => {
    expect(validateSettings(RUNTIME_DEFAULTS)).toEqual({ ok: true });
  });

  it.each(['"', "'", '\\', '$', '\n', '\u0000', '\u007f'])(
    'refuses %j in any value, naming the variable',
    (bad) => {
      const result = validateSettings({ ...RUNTIME_DEFAULTS, MAP_ATTRIBUTION: `a${bad}b` });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(/^santa-observer: MAP_ATTRIBUTION must not contain/);
      }
    },
  );

  it.each(['0', '9', '10', '19', '20', '22'])('accepts IMAGERY_MAX_ZOOM %s', (zoom) => {
    expect(validateSettings({ ...RUNTIME_DEFAULTS, IMAGERY_MAX_ZOOM: zoom })).toEqual({
      ok: true,
    });
  });

  it.each(['', '23', '99', '-1', '1.5', '014', ' 14', 'x'])(
    'refuses IMAGERY_MAX_ZOOM %j',
    (zoom) => {
      const result = validateSettings({ ...RUNTIME_DEFAULTS, IMAGERY_MAX_ZOOM: zoom });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe(
          `santa-observer: IMAGERY_MAX_ZOOM must be an integer from 0 to 22: ${zoom}`,
        );
      }
    },
  );

  it.each([';', ','])('refuses %j in MAP_CONNECT_SRC (it would end the CSP directive)', (bad) => {
    const result = validateSettings({
      ...RUNTIME_DEFAULTS,
      MAP_CONNECT_SRC: `https://a.example${bad} script-src *`,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^santa-observer: MAP_CONNECT_SRC/);
  });
});

describe('imageryOriginWarning', () => {
  it('is quiet when the imagery origin is allowed (case-insensitive, with or without a slash)', () => {
    expect(imageryOriginWarning(RUNTIME_DEFAULTS)).toBeUndefined();
    expect(
      imageryOriginWarning({
        ...RUNTIME_DEFAULTS,
        IMAGERY_URL: 'https://Tiles.Example/{z}/{x}/{y}.png',
        MAP_CONNECT_SRC: 'https://tiles.example/',
      }),
    ).toBeUndefined();
  });

  it('is quiet when IMAGERY_URL is empty (the built-in default)', () => {
    expect(imageryOriginWarning({ ...RUNTIME_DEFAULTS, IMAGERY_URL: '' })).toBeUndefined();
  });

  it('warns when the imagery origin is missing from MAP_CONNECT_SRC', () => {
    expect(
      imageryOriginWarning({
        ...RUNTIME_DEFAULTS,
        MAP_CONNECT_SRC: 'https://tiles.openfreemap.org',
      }),
    ).toBe(
      'santa-observer: warning: MAP_CONNECT_SRC may not allow https://tiles.maps.eox.at (IMAGERY_URL); satellite imagery would be blocked',
    );
  });
});
