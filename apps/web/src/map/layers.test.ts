import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getJourneyState, parseRoute, type JourneyState } from '@santa/core';
import { MERCATOR_MAX_LAT, santaFeature, stopsCollection, travelledFeature } from './layers.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);

const atPole = {
  ...getJourneyState(route, 2026, 0),
  position: { lat: 90, lon: 0 },
  headingDeg: 180,
};

describe('santaFeature', () => {
  it('places Santa with his heading', () => {
    const state: JourneyState = {
      ...atPole,
      position: { lat: 50.08, lon: 14.44 },
      headingDeg: 271,
    };
    expect(santaFeature(state, 'globe')).toEqual({
      type: 'Feature',
      properties: { heading: 271 },
      geometry: { type: 'Point', coordinates: [14.44, 50.08] },
    });
  });

  it('clamps latitude for Web Mercator only', () => {
    expect(santaFeature(atPole, 'mercator').geometry.coordinates).toEqual([0, MERCATOR_MAX_LAT]);
    expect(santaFeature(atPole, 'globe').geometry.coordinates).toEqual([0, 90]);
  });
});

describe('travelledFeature', () => {
  it('keeps unwrapped longitudes and clamps polar latitudes in mercator', () => {
    const line = travelledFeature(
      [
        [-150, 90],
        [-150, 80],
        [188, -14],
      ],
      'mercator',
    );
    expect(line.geometry.coordinates).toEqual([
      [-150, MERCATOR_MAX_LAT],
      [-150, 80],
      [188, -14],
    ]);
  });
});

describe('stopsCollection', () => {
  it('has one point per stop with its index as feature id', () => {
    const collection = stopsCollection(route);
    expect(collection.features).toHaveLength(route.stops.length);
    const third = collection.features[2]!;
    expect(third.id).toBe(2);
    expect(third.properties).toEqual({ index: 2, name: route.stops[2]!.name });
    expect(third.geometry.coordinates).toEqual([route.stops[2]!.lon, route.stops[2]!.lat]);
  });
});
