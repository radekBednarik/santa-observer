import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createFlyoverIndex, flyoverText, parsePlaces, PlacesValidationError } from '@santa/core';
import { loadPlaces, placesUrl } from './index.ts';

const fakeFetch =
  (body: unknown, ok = true, status = 200) =>
  () =>
    Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

const text = readFileSync(new URL(placesUrl), 'utf8');
const data = parsePlaces(JSON.parse(text));
const index = createFlyoverIndex(data);
const below = (lon: number, lat: number) => flyoverText(index, { lon, lat });

describe('places data', () => {
  it('points placesUrl at the committed places.json', () => {
    expect(placesUrl).toMatch(/\/data\/places\.json$/);
  });

  it('loads and validates the places', async () => {
    const loaded = await loadPlaces(fakeFetch(JSON.parse(text)));
    expect(loaded.areas.length).toBe(data.areas.length);
  });

  it('rejects an HTTP error and invalid data', async () => {
    await expect(loadPlaces(fakeFetch(null, false, 503))).rejects.toThrow(/503/);
    await expect(loadPlaces(fakeFetch({ version: 1 }))).rejects.toBeInstanceOf(
      PlacesValidationError,
    );
  });

  it('stays under the 600 KB gzip download budget (SC-005)', () => {
    expect(gzipSync(text).length).toBeLessThan(600 * 1024);
  });

  it('has every kind of area the map names (FR-006)', () => {
    const count = (kind: string) => data.areas.filter((a) => a.kind === kind).length;
    expect(count('continent')).toBe(7);
    expect(count('ocean')).toBeGreaterThanOrEqual(5);
    expect(count('sea')).toBeGreaterThanOrEqual(30);
    expect(count('region')).toBeGreaterThanOrEqual(50);
    expect(count('lake')).toBeGreaterThanOrEqual(10);
    expect(count('country')).toBeGreaterThanOrEqual(150);
    expect(data.rivers.length).toBeGreaterThanOrEqual(10);
  });

  it('spreads the landmarks over every inhabited continent', () => {
    const continentOf = (lon: number, lat: number) =>
      data.areas.find(
        (a) =>
          a.kind === 'country' && below(lon, lat).includes(a.name) && a.continent !== undefined,
      )?.continent;
    const perContinent = new Map<string, number>();
    for (const l of data.landmarks) {
      const c = continentOf(l.at[0], l.at[1]) ?? 'other';
      perContinent.set(c, (perContinent.get(c) ?? 0) + 1);
    }
    for (const c of ['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania']) {
      expect(perContinent.get(c) ?? 0, c).toBeGreaterThanOrEqual(4);
    }
  });
});

// SC-001: what the readout says at known places, against the real data.
describe('flyover readout over the real world (SC-001)', () => {
  it.each([
    ['France', 2.5, 46.5, 'France · Europe'],
    ['Brazil (Mato Grosso)', -55, -14, 'Mato Grosso Plateau · Brazil'],
    ['Sahara in Algeria', 3, 26, 'Sahara · Algeria'],
    ['Himalayas in Nepal', 84, 28.5, 'Himalayas · Nepal'],
    ['Alps in Austria', 12.5, 47.2, 'Alps · Austria'],
    ['open Pacific', -150, 0, 'Pacific Ocean'],
    ['South Pacific', -120, -40, 'Pacific Ocean'],
    ['North Atlantic', -40, 35, 'Atlantic Ocean'],
    ['South Atlantic', -15, -30, 'Atlantic Ocean'],
    ['Indian Ocean', 80, -20, 'Indian Ocean'],
    ['Mediterranean', 18, 35, 'Mediterranean Sea'],
    ['Caribbean', -75, 15, 'Caribbean Sea'],
    ['Lake Victoria', 33, -1.5, 'Lake Victoria · Tanzania'],
    ['North Pole', 0, 90, 'Arctic Ocean'],
    ['Antarctic plateau', 45, -85, 'Antarctic Plateau · Antarctica'],
    ['near the date line', 179.9, 0, 'Pacific Ocean'],
    ['other side of the date line', -179.9, 0, 'Pacific Ocean'],
    ['Australian outback', 125, -25, 'Western Plateau · Australia'],
    ['Egypt', 30, 27, 'Sahara · Egypt'],
    ['Canada (Canadian Shield)', -95, 57, 'Canadian Shield · Canada'],
    ['Poland', 19, 52, 'Poland · Europe'],
    ['Czechia', 15.5, 49.8, 'Czechia · Europe'],
    // Coasts: land wins over a coarse sea outline; a strait gets the nearest water.
    ['New York', -74, 40.71, 'United States · North America'],
    ['Lisbon', -9.14, 38.72, 'Portugal · Europe'],
    ['Hong Kong', 114.17, 22.3, 'China · Asia'],
    ['Istanbul (Bosphorus)', 28.98, 41.01, 'Black Sea'],
  ])('%s', (_name, lon, lat, expected) => {
    expect(below(lon, lat)).toBe(expected);
  });

  it('never gives an empty text on a world grid (FR-005)', () => {
    for (let lat = -90; lat <= 90; lat += 10) {
      for (let lon = -180; lon <= 180; lon += 10) {
        expect(below(lon, lat), `${String(lon)},${String(lat)}`).not.toBe('');
      }
    }
  });
});
