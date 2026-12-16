import { describe, expect, it } from 'vitest';
import { landmarksInView, type ViewMap } from './landmarkView.ts';

/** A flat fake map: 10 px per degree, (0, 0) in the middle of 1000 x 600. */
const map = (over: Partial<ViewMap> = {}): ViewMap => ({
  getZoom: () => 5,
  project: ([lon, lat]) => ({ x: 500 + lon * 10, y: 300 - lat * 10 }),
  unproject: ([x, y]) => ({ lng: (x - 500) / 10, lat: (300 - y) / 10 }),
  ...over,
});
const SIZE = { width: 1000, height: 600 };
const landmark = (id: string, lon: number, lat: number) => ({ id, at: [lon, lat] as const });
const run = (
  landmarks: ReturnType<typeof landmark>[],
  options: {
    map?: ViewMap;
    obstacles?: { left: number; top: number; right: number; bottom: number }[];
  } = {},
) =>
  landmarksInView({
    map: options.map ?? map(),
    size: SIZE,
    landmarks,
    obstacles: options.obstacles ?? [],
    from: { lon: 0, lat: 0 },
  });

describe('landmarks in view (specs/022 FR-002)', () => {
  it('lists landmarks inside the map with their distance from the gift-bringer', () => {
    const [a] = run([landmark('a', 10, 0), landmark('out', 60, 0)]);
    expect(a).toMatchObject({ id: 'a', fit: 'good' });
    expect(a?.distanceKm).toBeCloseTo(1112, -1);
    expect(run([landmark('out', 60, 0)])).toEqual([]);
  });

  it('is only just visible within 24 px of the edge or of an obstacle', () => {
    expect(run([landmark('a', 48.5, 0)])[0]?.fit).toBe('edge');
    const obstacles = [{ left: 100, top: 100, right: 300, bottom: 200 }];
    expect(run([landmark('a', -18.5, 15)], { obstacles })[0]?.fit).toBe('edge');
    expect(run([landmark('a', -30, 15)], { obstacles })[0]?.fit).toBe('covered');
    expect(run([landmark('a', -10, 15)], { obstacles })[0]?.fit).toBe('good');
  });

  it('leaves out landmarks behind the horizon', () => {
    // The far side projects into the view too; the same point belongs to a near-side place.
    const globe = map({ unproject: () => ({ lng: 0, lat: 0 }) });
    expect(run([landmark('far', 20, 0)], { map: globe })).toEqual([]);
    expect(run([landmark('near', 0.1, 0)], { map: globe })).toHaveLength(1);
  });

  it('sees nothing below the height where landmark icons are drawn', () => {
    expect(run([landmark('a', 0, 0)], { map: map({ getZoom: () => 3.7 }) })).toEqual([]);
    // The follow view settles just below zoom 4.
    expect(run([landmark('a', 0, 0)], { map: map({ getZoom: () => 3.9995 }) })).toHaveLength(1);
  });
});
