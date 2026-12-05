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
    };
    await expect(loadConfig(respond(JSON.stringify(config)))).resolves.toEqual(config);
  });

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
    const body = JSON.stringify({ tilesUrl: '', glyphsUrl: 42, attribution: null });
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
