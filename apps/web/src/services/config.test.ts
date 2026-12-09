import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, loadConfig } from './config.ts';

type FetchLike = Parameters<typeof loadConfig>[0];
const respond =
  (body: string, ok = true): FetchLike =>
  () =>
    Promise.resolve(new Response(body, { status: ok ? 200 : 500 }));

describe('loadConfig', () => {
  it('uses every field from a complete config', async () => {
    const config = {
      tilesUrl: 'https://tiles.example/planet',
      glyphsUrl: 'https://tiles.example/fonts/{fontstack}/{range}.pbf',
      attribution: 'Example tiles',
      imageryUrl: 'https://imagery.example/{z}/{x}/{y}.jpg',
      imageryAttribution: 'Example imagery',
      imageryMaxZoom: 19,
      nightLightsUrl: 'https://lights.example/night.jpg',
      nightLightsAttribution: 'Example night lights',
    };
    await expect(loadConfig(respond(JSON.stringify(config)))).resolves.toEqual(config);
  });

  it('defaults to the free, key-less EOX Sentinel-2 cloudless imagery (004 FR-009)', () => {
    expect(DEFAULT_CONFIG.imageryUrl).toBe(
      'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
    );
    expect(DEFAULT_CONFIG.imageryAttribution).toBe(
      'Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
    );
    expect(DEFAULT_CONFIG.imageryMaxZoom).toBe(14);
  });

  it.each([
    [0, 0],
    [22, 22],
    ['17', 17],
  ])('accepts imagery max zoom %j', async (value, expected) => {
    const result = await loadConfig(respond(JSON.stringify({ imageryMaxZoom: value })));
    expect(result.imageryMaxZoom).toBe(expected);
  });

  it.each([[-1], [23], [12.5], ['abc'], [''], [null], [true], ['1e1'], [' 14']])(
    'falls back to the default imagery max zoom for %j',
    async (value) => {
      const result = await loadConfig(respond(JSON.stringify({ imageryMaxZoom: value })));
      expect(result.imageryMaxZoom).toBe(DEFAULT_CONFIG.imageryMaxZoom);
    },
  );

  it('defaults to the bundled NASA Black Marble city lights (specs/015 FR-019)', () => {
    expect(DEFAULT_CONFIG.nightLightsUrl).toBe('/test-base/textures/night-lights.jpg');
    expect(DEFAULT_CONFIG.nightLightsAttribution).toBe('Night lights: NASA Black Marble');
  });

  it.each([[''], ['   '], [null], [3]])(
    'falls back to the bundled city lights for %j',
    async (value) => {
      const result = await loadConfig(
        respond(JSON.stringify({ nightLightsUrl: value, nightLightsAttribution: value })),
      );
      expect(result.nightLightsUrl).toBe(DEFAULT_CONFIG.nightLightsUrl);
      expect(result.nightLightsAttribution).toBe(DEFAULT_CONFIG.nightLightsAttribution);
    },
  );

  it('fetches config.json under the base path', async () => {
    const urls: string[] = [];
    await loadConfig((url) => {
      urls.push(url);
      return Promise.resolve(new Response('{}'));
    });
    expect(urls).toEqual(['/test-base/config.json']);
  });

  it('falls back to defaults field by field for a partial config', async () => {
    const result = await loadConfig(respond(JSON.stringify({ tilesUrl: 'https://t.example/x' })));
    expect(result).toEqual({ ...DEFAULT_CONFIG, tilesUrl: 'https://t.example/x' });
  });

  it('treats empty strings and non-string values as missing (unset env vars render as "")', async () => {
    const body = JSON.stringify({
      tilesUrl: '',
      glyphsUrl: 42,
      attribution: null,
      imageryUrl: '  ',
      imageryAttribution: '',
    });
    await expect(loadConfig(respond(body))).resolves.toEqual(DEFAULT_CONFIG);
  });

  it.each([
    ['non-JSON body', respond('<html>oops</html>')],
    ['JSON that is not an object', respond('[1, 2]')],
    ['HTTP error', respond('{}', false)],
    ['network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('returns the defaults for a %s', async (_label, fetchImpl) => {
    await expect(loadConfig(fetchImpl)).resolves.toEqual(DEFAULT_CONFIG);
  });
});
