import { describe, expect, it } from 'vitest';
import { createLandTest, spansFromSamples } from './enrich.ts';

describe('spansFromSamples', () => {
  it('turns land runs into spans covering half a step either side', () => {
    // 11 samples, step 0.1: land at samples 2-4 and 9-10.
    const samples = [0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1].map(Boolean);
    expect(spansFromSamples(samples)).toEqual([
      [0.15, 0.45],
      [0.85, 1],
    ]);
  });

  it('drops single-sample runs and handles all-land and all-sea legs', () => {
    expect(spansFromSamples([0, 1, 0, 0, 0].map(Boolean))).toEqual([]);
    expect(spansFromSamples([1, 1, 1].map(Boolean))).toEqual([[0, 1]]);
    expect(spansFromSamples([false, false])).toEqual([]);
  });
});

describe('createLandTest', () => {
  const square = (x: number, y: number) => [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
    [x, y],
  ];
  const isLand = createLandTest({
    features: [
      { geometry: { type: 'Polygon', coordinates: [square(0, 0)] } },
      { geometry: { type: 'MultiPolygon', coordinates: [[square(20, 20)], [square(-180, -5)]] } },
      { geometry: null },
    ],
  });

  it('finds points inside polygons and multipolygons, across grid cells', () => {
    expect(isLand(0.5, 0.5)).toBe(true);
    expect(isLand(20.5, 20.5)).toBe(true);
    expect(isLand(-179.5, -4.5)).toBe(true);
    expect(isLand(5, 5)).toBe(false);
    expect(isLand(-0.5, 0.5)).toBe(false);
  });
});
