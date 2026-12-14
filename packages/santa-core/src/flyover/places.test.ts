import { describe, expect, it } from 'vitest';
import { parsePlaces, PlacesValidationError, type PlaceData } from './places.ts';

const square = (lon: number, lat: number, size = 1): number[][][][] => [
  [
    [
      [lon, lat],
      [lon + size, lat],
      [lon + size, lat + size],
      [lon, lat + size],
      [lon, lat],
    ],
  ],
];

function landmark(i: number) {
  return {
    id: `lm-${String(i)}`,
    name: `Landmark ${String(i)}`,
    country: 'Testland',
    kind: i % 2 === 0 ? 'natural' : 'built',
    at: [i, i / 2],
    fact: 'A short fact.',
  };
}

function valid(): Record<string, unknown> {
  return {
    version: 1,
    areas: [
      {
        id: 'country:testland',
        kind: 'country',
        name: 'Testland',
        continent: 'Europe',
        areaKm2: 12000,
        bbox: [0, 0, 1, 1],
        polygons: square(0, 0),
      },
      {
        id: 'ocean:test-ocean',
        kind: 'ocean',
        name: 'Test Ocean',
        label: [10, 10],
        areaKm2: 1e6,
        bbox: [5, 5, 15, 15],
        polygons: square(5, 5, 10),
      },
    ],
    rivers: [
      {
        name: 'Test River',
        lines: [
          [
            [0, 0],
            [1, 1],
          ],
        ],
      },
    ],
    landmarks: Array.from({ length: 60 }, (_, i) => landmark(i)),
  };
}

describe('parsePlaces', () => {
  it('accepts valid data and freezes it', () => {
    const data: PlaceData = parsePlaces(valid());
    expect(data.areas).toHaveLength(2);
    expect(Object.isFrozen(data.areas[0])).toBe(true);
  });

  it('rejects a wrong version', () => {
    expect(() => parsePlaces({ ...valid(), version: 2 })).toThrow(PlacesValidationError);
  });

  it('rejects empty areas', () => {
    expect(() => parsePlaces({ ...valid(), areas: [] })).toThrow(/areas/);
  });

  it('rejects duplicate area ids', () => {
    const data = valid();
    const areas = data.areas as Record<string, unknown>[];
    areas.push({ ...areas[0] });
    expect(() => parsePlaces(data)).toThrow(/duplicate area id 'country:testland'/);
  });

  it('rejects an unknown kind', () => {
    const data = valid();
    (data.areas as Record<string, unknown>[])[0] = {
      ...(data.areas as Record<string, unknown>[])[0],
      kind: 'planet',
    };
    expect(() => parsePlaces(data)).toThrow(/areas\.0\.kind/);
  });

  it('rejects a non-positive area', () => {
    const data = valid();
    (data.areas as Record<string, unknown>[])[0] = {
      ...(data.areas as Record<string, unknown>[])[0],
      areaKm2: 0,
    };
    expect(() => parsePlaces(data)).toThrow(/areaKm2/);
  });

  it('needs 50 to 70 landmarks', () => {
    const data = valid();
    expect(() =>
      parsePlaces({ ...data, landmarks: (data.landmarks as unknown[]).slice(0, 49) }),
    ).toThrow(/landmarks/);
    const many = Array.from({ length: 71 }, (_, i) => landmark(i));
    expect(() => parsePlaces({ ...data, landmarks: many })).toThrow(/landmarks/);
  });

  it('rejects duplicate landmark ids', () => {
    const data = valid();
    const landmarks = data.landmarks as Record<string, unknown>[];
    landmarks[1] = { ...landmarks[1], id: 'lm-0' };
    expect(() => parsePlaces(data)).toThrow(/duplicate landmark id 'lm-0'/);
  });

  it('rejects a landmark outside the globe', () => {
    const data = valid();
    const landmarks = data.landmarks as Record<string, unknown>[];
    landmarks[0] = { ...landmarks[0], at: [181, 0] };
    expect(() => parsePlaces(data)).toThrow(/landmarks\.0\.at/);
    landmarks[0] = { ...landmarks[0], at: [0, -91] };
    expect(() => parsePlaces(data)).toThrow(/landmarks\.0\.at/);
  });

  it('limits a fact to 1-140 characters', () => {
    const data = valid();
    const landmarks = data.landmarks as Record<string, unknown>[];
    landmarks[0] = { ...landmarks[0], fact: '' };
    expect(() => parsePlaces(data)).toThrow(/fact/);
    landmarks[0] = { ...landmarks[0], fact: 'x'.repeat(141) };
    expect(() => parsePlaces(data)).toThrow(/fact/);
    landmarks[0] = { ...landmarks[0], fact: 'x'.repeat(140) };
    expect(() => parsePlaces(data)).not.toThrow();
  });

  it('rejects an unknown landmark kind', () => {
    const data = valid();
    const landmarks = data.landmarks as Record<string, unknown>[];
    landmarks[0] = { ...landmarks[0], kind: 'ghost' };
    expect(() => parsePlaces(data)).toThrow(/landmarks\.0\.kind/);
  });
});
