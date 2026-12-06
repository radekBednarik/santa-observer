import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseRoute } from '@santa/core';
import { loadPreferences, PREFERENCES_KEY, savePreferences } from './preferences.ts';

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
      areaStopId: route.stops[3]!.id,
    });
    expect(localStorage.getItem(PREFERENCES_KEY)).not.toBeNull();
    expect(loadPreferences(route)).toEqual({
      view: '3d',
      follow: false,
      basemap: 'satellite',
      chase: false,
      sound: true,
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
        { view: '3d', follow: true, basemap: 'satellite', chase: true, sound: true },
        broken,
      );
    }).not.toThrow();
    expect(loadPreferences(route, broken)).toEqual({
      view: '2d',
      follow: true,
      basemap: 'night',
      chase: false,
      sound: true,
    });
  });
});
