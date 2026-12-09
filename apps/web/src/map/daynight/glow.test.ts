import { describe, expect, it } from 'vitest';
import { validateStyleMin, type StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { sunPosition, type LngLat } from '@santa/core';
import { GLOW_DAY_ALPHA, GLOW_NIGHT_ALPHA, glowGradient, MAX_GLOW_STOPS } from './glow.ts';

// Christmas Eve 22:00 UTC: Europe in night, the Americas in daylight.
const sun = sunPosition(Date.parse('2026-12-24T22:00:00Z'));
const path: LngLat[] = [
  [14.44, 50.08], // Prague, night
  [-0.13, 51.51], // London, night
  [-74.0, 40.71], // New York, day
  [-118.24, 34.05], // Los Angeles, day
];

/** [progress, alpha] pairs of a gradient expression. */
function stops(expression: unknown[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 3; i < expression.length; i += 2) {
    const colour = String(expression[i + 1]);
    const alpha = Number(/rgba\([^)]*,\s*([\d.]+)\)/.exec(colour)?.[1]);
    out.push([Number(expression[i]), alpha]);
  }
  return out;
}

describe('glowGradient (specs/015 FR-016, research R7)', () => {
  it('is a valid MapLibre line-gradient', () => {
    const style: StyleSpecification = {
      version: 8,
      sources: {
        path: {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          lineMetrics: true,
        },
      },
      layers: [
        {
          id: 'glow',
          type: 'line',
          source: 'path',
          paint: { 'line-gradient': glowGradient(path, sun, '#ffd166') },
        },
      ],
    };
    expect(validateStyleMin(style)).toEqual([]);
  });

  it('interpolates on line-progress from 0 to 1 with strictly increasing stops', () => {
    const expression = glowGradient(path, sun, '#ffd166') as unknown[];
    expect(expression.slice(0, 3)).toEqual(['interpolate', ['linear'], ['line-progress']]);
    const progress = stops(expression).map(([p]) => p);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeLessThanOrEqual(MAX_GLOW_STOPS);
    for (let i = 1; i < progress.length; i++) {
      expect(progress[i]).toBeGreaterThan(progress[i - 1] ?? Infinity);
    }
  });

  it('glows stronger at night than by day', () => {
    const pairs = stops(glowGradient(path, sun, '#ffd166') as unknown[]);
    expect(pairs[0]?.[1]).toBeCloseTo(GLOW_NIGHT_ALPHA, 2); // Prague
    expect(pairs.at(-1)?.[1]).toBeCloseTo(GLOW_DAY_ALPHA, 2); // Los Angeles
    expect(GLOW_NIGHT_ALPHA).toBeGreaterThan(GLOW_DAY_ALPHA);
  });

  it('uses the given glow colour', () => {
    expect(JSON.stringify(glowGradient(path, sun, '#fff1c1'))).toContain('rgba(255, 241, 193,');
  });

  it('is constant for an empty or single-point path, or without a sun', () => {
    for (const short of [[], [[14.44, 50.08]]] as LngLat[][]) {
      const pairs = stops(glowGradient(short, sun, '#ffd166') as unknown[]);
      expect(pairs.map(([p]) => p)).toEqual([0, 1]);
      expect(pairs[0]?.[1]).toBe(pairs[1]?.[1]);
    }
    const pairs = stops(glowGradient(path, null, '#ffd166') as unknown[]);
    expect(pairs.every(([, a]) => a === GLOW_DAY_ALPHA)).toBe(true);
  });
});
