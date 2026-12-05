import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parsePreferences, serializePreferences } from './prefs.ts';
import { parseRoute } from '../route/parse.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const route = parseRoute(buildRouteFixture());
const knownId = route.stops[10]!.id;

describe('parsePreferences', () => {
  it('defaults to the 2D view with Follow Santa on', () => {
    expect(DEFAULT_PREFERENCES).toEqual({ view: '2d', follow: true });
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['non-JSON', '{oops'],
    ['JSON array', '[1,2]'],
    ['JSON string', '"3d"'],
    ['JSON null', 'null'],
  ])('returns the defaults for %s input', (_label, raw) => {
    expect(parsePreferences(raw, route)).toEqual(DEFAULT_PREFERENCES);
  });

  it('never throws, whatever is stored', () => {
    for (const raw of ['{"view":{}}', '{"follow":"yes"}', '{"__proto__":{"view":"3d"}}', '1e999']) {
      expect(() => parsePreferences(raw, route)).not.toThrow();
    }
  });

  it('reads a valid view, follow flag and known area stop', () => {
    const raw = JSON.stringify({ view: '3d', follow: false, areaStopId: knownId });
    expect(parsePreferences(raw, route)).toEqual({
      view: '3d',
      follow: false,
      areaStopId: knownId,
    });
  });

  it('falls back field by field for invalid values', () => {
    const raw = JSON.stringify({ view: '4d', follow: 'no', areaStopId: 42 });
    expect(parsePreferences(raw, route)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(JSON.stringify({ view: '3d', follow: 1 }), route)).toEqual({
      view: '3d',
      follow: true,
    });
  });

  it('ignores an area stop id that is not on the route', () => {
    const raw = JSON.stringify({ view: '2d', follow: true, areaStopId: 'zz-not-a-stop' });
    expect(parsePreferences(raw, route)).toEqual({ view: '2d', follow: true });
  });

  it('never carries coordinates or unknown fields through (FR-030)', () => {
    const raw = JSON.stringify({ view: '2d', follow: true, lat: 50.1, lon: 14.4, extra: 1 });
    expect(parsePreferences(raw, route)).toEqual({ view: '2d', follow: true });
  });
});

describe('serializePreferences', () => {
  it('round-trips through parsePreferences', () => {
    const prefs = { view: '3d', follow: false, areaStopId: knownId } as const;
    expect(parsePreferences(serializePreferences(prefs), route)).toEqual(prefs);
    expect(parsePreferences(serializePreferences(DEFAULT_PREFERENCES), route)).toEqual(
      DEFAULT_PREFERENCES,
    );
  });

  it('writes only the known fields', () => {
    expect(JSON.parse(serializePreferences({ view: '2d', follow: true }))).toEqual({
      view: '2d',
      follow: true,
    });
  });
});
