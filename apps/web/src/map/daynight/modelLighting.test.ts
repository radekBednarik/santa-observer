import { describe, expect, it } from 'vitest';
import type { SunPosition } from '@santa/core';
import { modelLighting, MOONLIGHT_SKY, WARM_KEY } from './modelLighting.ts';

const RAD = Math.PI / 180;
/** A sun at a given elevation and compass azimuth as seen from (lat, lng). */
function sunSeenFrom(
  lat: number,
  lng: number,
  elevationDeg: number,
  azimuthDeg: number,
): SunPosition {
  const phi = lat * RAD;
  const lam = lng * RAD;
  const up = [Math.sin(lam) * Math.cos(phi), Math.sin(phi), Math.cos(lam) * Math.cos(phi)];
  const east = [Math.cos(lam), 0, -Math.sin(lam)];
  const north = [-Math.sin(phi) * Math.sin(lam), Math.cos(phi), -Math.sin(phi) * Math.cos(lam)];
  const e = elevationDeg * RAD;
  const a = azimuthDeg * RAD;
  const v = [0, 1, 2].map(
    (i) =>
      (up[i] ?? 0) * Math.sin(e) +
      Math.cos(e) * ((north[i] ?? 0) * Math.cos(a) + (east[i] ?? 0) * Math.sin(a)),
  ) as [number, number, number];
  return {
    lat: Math.asin(v[1]) / RAD,
    lng: Math.atan2(v[0], v[2]) / RAD,
    vector: v,
  };
}

const close = (a: readonly number[], b: readonly number[]) => {
  a.forEach((value, i) => {
    expect(value).toBeCloseTo(b[i] ?? NaN, 9);
  });
};

describe('modelLighting (specs/015 FR-011, FR-012, research R8)', () => {
  it('points the key light at the sun in model axes (+X left, +Y up, +Z forward)', () => {
    const lat = 50;
    const lng = 14;
    // Sun due north on the horizon-ish, model heading north: straight ahead.
    close(modelLighting(sunSeenFrom(lat, lng, 0, 0), lat, lng, 0, 'team').keyDir, [0, 0, 1]);
    // Same sun, model heading east: the sun is on the model's left.
    close(modelLighting(sunSeenFrom(lat, lng, 0, 0), lat, lng, 90, 'team').keyDir, [1, 0, 0]);
    // Sun due east, heading north: on the right (−X).
    close(modelLighting(sunSeenFrom(lat, lng, 0, 90), lat, lng, 0, 'team').keyDir, [-1, 0, 0]);
    // Overhead: up.
    close(modelLighting(sunSeenFrom(lat, lng, 90, 0), lat, lng, 33, 'team').keyDir, [0, 1, 0]);
  });

  it('gives a unit key direction', () => {
    const { keyDir } = modelLighting(sunSeenFrom(-33, 151, 27, 200), -33, 151, 123, 'team');
    expect(Math.hypot(...keyDir)).toBeCloseTo(1, 12);
  });

  it('works at the North Pole', () => {
    const { keyDir } = modelLighting(sunSeenFrom(90, 0, 10, 0), 90, 0, 0, 'home');
    expect(Math.hypot(...keyDir)).toBeCloseTo(1, 9);
    expect(keyDir[1]).toBeCloseTo(Math.sin(10 * RAD), 9);
  });

  it('shines fully by day, not at all at night, smoothly in between', () => {
    const at = (e: number) => modelLighting(sunSeenFrom(0, 0, e, 90), 0, 0, 0, 'team');
    expect(at(6).keyIntensity).toBeCloseTo(1.6, 9);
    expect(at(40).keyIntensity).toBeCloseTo(1.6, 9);
    expect(at(-4).keyIntensity).toBe(0);
    expect(at(-30).keyIntensity).toBe(0);
    let previous = 0;
    for (let e = -4; e <= 6; e += 0.5) {
      const k = at(e).keyIntensity;
      expect(k).toBeGreaterThanOrEqual(previous);
      previous = k;
    }
  });

  it('warms the key light near the horizon and whitens it high up', () => {
    const at = (e: number) => modelLighting(sunSeenFrom(0, 0, e, 90), 0, 0, 0, 'team');
    expect(at(1).keyColor).toBe(WARM_KEY);
    expect(at(20).keyColor).toBe(0xffffff);
  });

  it('dims the sky light to moonlight at night, with a higher floor at home', () => {
    const day = modelLighting(sunSeenFrom(0, 0, 45, 90), 0, 0, 0, 'team');
    const night = modelLighting(sunSeenFrom(0, 0, -40, 90), 0, 0, 0, 'team');
    const home = modelLighting(sunSeenFrom(90, 0, -23, 0), 90, 0, 0, 'home');
    expect(day.skyIntensity).toBeCloseTo(2.2, 9);
    expect(day.skyColor).toBe(0xffffff);
    expect(night.skyIntensity).toBeCloseTo(0.9, 9);
    expect(night.skyColor).toBe(MOONLIGHT_SKY);
    expect(home.skyIntensity).toBeCloseTo(1.3, 9);
    expect(home.keyIntensity).toBe(0);
  });

  it('makes full night at least 40% darker than full day (SC-005)', () => {
    const total = (l: { keyIntensity: number; skyIntensity: number }) =>
      l.keyIntensity + l.skyIntensity;
    const day = modelLighting(sunSeenFrom(0, 0, 45, 90), 0, 0, 0, 'team');
    for (const kind of ['team', 'home'] as const) {
      const night = modelLighting(sunSeenFrom(0, 0, -40, 90), 0, 0, 0, kind);
      expect(total(night)).toBeLessThanOrEqual(0.6 * total(day));
    }
  });
});
