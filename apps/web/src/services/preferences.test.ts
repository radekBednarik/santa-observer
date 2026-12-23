import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parseRoute } from '@santa/core';
import {
  loadPreferences,
  loadSavedBringer,
  PREFERENCES_KEY,
  savePreferences,
} from './preferences.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);

afterEach(() => {
  localStorage.clear();
});

describe('preferences storage', () => {
  it('saves and loads through localStorage', () => {
    savePreferences({
      view: '3d',
      follow: false,
      basemap: 'satellite',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
      areaStopId: route.stops[3]!.id,
    });
    expect(localStorage.getItem(PREFERENCES_KEY)).not.toBeNull();
    expect(loadPreferences(route)).toEqual({
      view: '3d',
      follow: false,
      basemap: 'satellite',
      chase: false,
      sound: true,
      music: true,
      snow: true,
      autoLandmarks: true,
      bringer: 'santa',
      areaStopId: route.stops[3]!.id,
    });
  });

  it('uses defaults and does not throw when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => {
      savePreferences(
        {
          view: '3d',
          follow: true,
          basemap: 'satellite',
          chase: true,
          sound: true,
          music: true,
          snow: true,
          autoLandmarks: true,
          bringer: 'santa',
        },
        broken,
      );
    }).not.toThrow();
    // Nothing readable counts as a first visit (specs/007 FR-023).
    expect(loadPreferences(route, broken)).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('loadSavedBringer (specs/012: right texts and theme from the first paint)', () => {
  it('reads the saved choice without the route', () => {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ bringer: 'jezisek' }));
    expect(loadSavedBringer()).toBe('jezisek');
  });

  it.each([
    ['nothing saved', null],
    ['broken JSON', '{'],
    ['an unknown value', '{"bringer":"x"}'],
  ])('is Santa for %s', (_label, raw) => {
    if (raw !== null) localStorage.setItem(PREFERENCES_KEY, raw);
    expect(loadSavedBringer()).toBe('santa');
  });

  it('is Santa when storage cannot be read', () => {
    const storage = {
      getItem: () => {
        throw new Error('denied');
      },
    } as unknown as Storage;
    expect(loadSavedBringer(storage)).toBe('santa');
  });
});
