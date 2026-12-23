import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parsePreferences, serializePreferences } from './prefs.ts';
import { parseRoute } from '../route/parse.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const route = parseRoute(buildRouteFixture());
const knownId = route.stops[10]!.id;
/** What a saved record falls back to field by field (earlier behaviour, not first-visit). */
const FALLBACKS = {
  view: '2d',
  follow: true,
  basemap: 'night',
  chase: false,
  sound: true,
  music: true,
  snow: true,
  autoLandmarks: true,
  bringer: 'santa',
};

describe('parsePreferences', () => {
  it('opens a first visit on the satellite globe, following Santa from behind (specs/007 FR-023)', () => {
    expect(DEFAULT_PREFERENCES).toEqual({
      view: '3d',
      follow: true,
      basemap: 'satellite',
      chase: true,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
    });
  });

  it('keeps the earlier fallbacks for fields missing from saved preferences', () => {
    // A returning visitor saved before specs/004 and 005: their map and view stay as they were.
    expect(parsePreferences(JSON.stringify({ view: '2d', follow: true }), route)).toEqual({
      view: '2d',
      follow: true,
      basemap: 'night',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
    });
    expect(parsePreferences(JSON.stringify({ follow: false }), route).view).toBe('2d');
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
      basemap: 'night',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
      areaStopId: knownId,
    });
  });

  it('reads a saved satellite basemap (004 FR-008)', () => {
    const raw = JSON.stringify({ view: '2d', follow: true, basemap: 'satellite' });
    expect(parsePreferences(raw, route)).toEqual({
      view: '2d',
      follow: true,
      basemap: 'satellite',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
    });
  });

  it.each([['hybrid'], [''], [1], [null], [{}]])(
    'falls back to the night map for basemap %j (004 FR-007)',
    (basemap) => {
      const raw = JSON.stringify({ view: '2d', follow: true, basemap });
      expect(parsePreferences(raw, route).basemap).toBe('night');
    },
  );

  it('falls back to the night map when no basemap was saved (stored before 004)', () => {
    expect(parsePreferences(JSON.stringify({ view: '3d', follow: true }), route).basemap).toBe(
      'night',
    );
  });

  it('reads a saved "Behind Santa" choice (005 FR-012)', () => {
    const raw = JSON.stringify({ view: '3d', follow: true, basemap: 'night', chase: true });
    expect(parsePreferences(raw, route).chase).toBe(true);
  });

  it.each([['yes'], [1], [null], [{}]])('falls back to chase off for %j', (chase) => {
    const raw = JSON.stringify({ view: '3d', follow: true, chase });
    expect(parsePreferences(raw, route).chase).toBe(false);
  });

  it('starts with chase off when none was saved (stored before 005)', () => {
    expect(parsePreferences(JSON.stringify({ view: '3d', follow: true }), route).chase).toBe(false);
  });

  it('falls back field by field for invalid values', () => {
    const raw = JSON.stringify({ view: '4d', follow: 'no', areaStopId: 42 });
    expect(parsePreferences(raw, route)).toEqual(FALLBACKS);
    expect(parsePreferences(JSON.stringify({ view: '3d', follow: 1 }), route)).toEqual({
      view: '3d',
      follow: true,
      basemap: 'night',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
    });
  });

  it('ignores an area stop id that is not on the route', () => {
    const raw = JSON.stringify({ view: '2d', follow: true, areaStopId: 'zz-not-a-stop' });
    expect(parsePreferences(raw, route)).toEqual(FALLBACKS);
  });

  it('never carries coordinates or unknown fields through (FR-030)', () => {
    const raw = JSON.stringify({ view: '2d', follow: true, lat: 50.1, lon: 14.4, extra: 1 });
    expect(parsePreferences(raw, route)).toEqual(FALLBACKS);
  });
});

describe('serializePreferences', () => {
  it('round-trips through parsePreferences', () => {
    const prefs = {
      view: '3d',
      follow: true,
      basemap: 'satellite',
      chase: true,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
      areaStopId: knownId,
    } as const;
    expect(parsePreferences(serializePreferences(prefs), route)).toEqual(prefs);
    expect(parsePreferences(serializePreferences(DEFAULT_PREFERENCES), route)).toEqual(
      DEFAULT_PREFERENCES,
    );
  });

  it('writes only the known fields', () => {
    expect(
      JSON.parse(
        serializePreferences({
          view: '2d',
          follow: true,
          basemap: 'night',
          chase: false,
          sound: true,
          music: true,
          snow: true,
          autoLandmarks: true,
          bringer: 'santa',
        }),
      ),
    ).toEqual({
      view: '2d',
      follow: true,
      basemap: 'night',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
    });
  });
});

describe('music preference (specs/027 FR-008, FR-009)', () => {
  const music = (saved: object) => parsePreferences(JSON.stringify(saved), route).music;

  it('is on for a first visit and round-trips on its own', () => {
    expect(DEFAULT_PREFERENCES.music).toBe(true);
    const prefs = { ...DEFAULT_PREFERENCES, music: false };
    expect(parsePreferences(serializePreferences(prefs), route)).toEqual(prefs);
    expect(music({ music: true, sound: false })).toBe(true);
  });

  it('follows the saved sound when no music choice is saved', () => {
    expect(music({ sound: false })).toBe(false);
    expect(music({ sound: true })).toBe(true);
    expect(music({ view: '2d' })).toBe(true);
    expect(music({ sound: false, music: 'yes' })).toBe(false);
  });
});

describe('sound preference (specs/007 FR-009)', () => {
  it('is on by default', () => {
    expect(DEFAULT_PREFERENCES.sound).toBe(true);
    expect(parsePreferences(JSON.stringify({ view: '2d' }), route).sound).toBe(true);
  });

  it('reads a saved choice', () => {
    expect(parsePreferences(JSON.stringify({ sound: false }), route).sound).toBe(false);
    expect(parsePreferences(JSON.stringify({ sound: true, snow: true }), route).sound).toBe(true);
  });

  it.each([['off'], [0], [null], [{}]])('falls back to sound on for %j', (sound) => {
    expect(parsePreferences(JSON.stringify({ sound }), route).sound).toBe(true);
  });

  it('round-trips through serialization', () => {
    const prefs = { ...DEFAULT_PREFERENCES, sound: false };
    expect(parsePreferences(serializePreferences(prefs), route)).toEqual(prefs);
  });
});

describe('snow preference (specs/011 FR-026)', () => {
  it('is on for a first visit and for preferences saved before it existed', () => {
    expect(DEFAULT_PREFERENCES.snow).toBe(true);
    expect(parsePreferences(JSON.stringify({ view: '2d', sound: false }), route).snow).toBe(true);
  });

  it('keeps a saved choice', () => {
    expect(parsePreferences(JSON.stringify({ snow: false }), route).snow).toBe(false);
    expect(parsePreferences(JSON.stringify({ snow: true }), route).snow).toBe(true);
  });

  it.each([['off'], [0], [null], [{}]])('falls back to snow on for %j', (snow) => {
    expect(parsePreferences(JSON.stringify({ snow }), route).snow).toBe(true);
  });

  it('always writes the field and round-trips it', () => {
    const prefs = { ...DEFAULT_PREFERENCES, snow: false };
    const raw = serializePreferences(prefs);
    expect(JSON.parse(raw)).toHaveProperty('snow', false);
    expect(parsePreferences(raw, route)).toEqual(prefs);
  });
});

describe('bringer preference (specs/012 FR-002)', () => {
  it('shows Santa on a first visit and when nothing valid is saved', () => {
    expect(DEFAULT_PREFERENCES.bringer).toBe('santa');
    expect(parsePreferences(JSON.stringify({ view: '2d' }), route).bringer).toBe('santa');
  });

  it.each([['santa'], ['jezisek']] as const)('keeps a saved %s', (bringer) => {
    expect(parsePreferences(JSON.stringify({ bringer }), route).bringer).toBe(bringer);
  });

  it.each([['Ježíšek'], ['baby'], [1], [null], [{}]])('falls back to Santa for %j', (bringer) => {
    expect(parsePreferences(JSON.stringify({ bringer }), route).bringer).toBe('santa');
  });

  it('always writes the choice', () => {
    const raw = serializePreferences({ ...DEFAULT_PREFERENCES, bringer: 'jezisek' });
    expect(JSON.parse(raw)).toHaveProperty('bringer', 'jezisek');
    expect(parsePreferences(raw, route).bringer).toBe('jezisek');
  });
});

describe('automatic landmark tiles preference (specs/022 FR-008)', () => {
  it('is on for a first visit and for preferences saved before it existed', () => {
    expect(DEFAULT_PREFERENCES.autoLandmarks).toBe(true);
    expect(parsePreferences(JSON.stringify({ view: '3d' }), route).autoLandmarks).toBe(true);
    expect(parsePreferences(JSON.stringify({ autoLandmarks: 'no' }), route).autoLandmarks).toBe(
      true,
    );
  });

  it('keeps a saved choice', () => {
    const raw = serializePreferences({ ...DEFAULT_PREFERENCES, autoLandmarks: false });
    expect(parsePreferences(raw, route).autoLandmarks).toBe(false);
  });
});
