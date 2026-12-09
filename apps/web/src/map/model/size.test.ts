import { describe, expect, it } from 'vitest';
import { BASE_PX, homeSizePx, pxToGlobeUnits, pxToMercatorUnits, sizePx } from './size.ts';

const laptop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

describe('sizePx (FR-004, research R4)', () => {
  it('is 1.5 x the 32 px flat sleigh at the start zoom', () => {
    expect(BASE_PX).toBe(48);
    expect(sizePx(1.4, laptop)).toBeCloseTo(48, 9);
  });

  it('never gets smaller than that when zoomed out', () => {
    expect(sizePx(0, laptop)).toBe(48);
  });

  it('grows as the visitor zooms in, slower than the map', () => {
    const a = sizePx(2, laptop);
    const b = sizePx(3, laptop);
    expect(b).toBeGreaterThan(a);
    expect(b / a).toBeLessThan(2);
  });

  it('is capped at one fifth of the shorter screen side', () => {
    expect(sizePx(12, laptop)).toBe(180);
    expect(sizePx(12, phone)).toBe(78);
  });

  it('keeps the base size on a tiny viewport (the cap never undercuts the minimum)', () => {
    expect(sizePx(10, { width: 200, height: 150 })).toBe(48);
  });
});

describe('pixel to model-space units', () => {
  it('globe: one planet radius is 512 · 2^zoom / 2π / cos(centerLat) pixels (MapLibre getGlobeRadiusPixels)', () => {
    const radiusPx = (512 * 2 ** 3) / (2 * Math.PI) / Math.cos(Math.PI / 4);
    expect(pxToGlobeUnits(radiusPx, 3, 45)).toBeCloseTo(1, 12);
  });

  it('globe and mercator agree on the size at the centre latitude (no jump in the transition)', () => {
    for (const lat of [0, 30, 55, 70, -64]) {
      const globe = pxToGlobeUnits(100, 4, lat);
      const mercator = pxToMercatorUnits(100, 4);
      // One mercator unit spans 2π·cos(lat) planet radii east-west at that latitude.
      expect(globe).toBeCloseTo(mercator * 2 * Math.PI * Math.cos((lat * Math.PI) / 180), 12);
    }
  });

  it('stays finite at the poles', () => {
    expect(Number.isFinite(pxToGlobeUnits(48, 2, 90))).toBe(true);
  });

  it('mercator: the world is 512 · 2^zoom pixels wide', () => {
    expect(pxToMercatorUnits(512 * 2 ** 4, 4)).toBeCloseTo(1, 12);
  });
});

describe('homeSizePx (specs/014: zoom in to the home)', () => {
  it('matches the team when zoomed out, so the parked team fits', () => {
    expect(homeSizePx(0, laptop)).toBe(sizePx(0, laptop));
    expect(homeSizePx(1.4, laptop)).toBeCloseTo(sizePx(1.4, laptop), 9);
  });

  it('is never smaller than the team, and grows with the map when zoomed in', () => {
    for (const zoom of [0, 2, 3, 4, 6, 9]) {
      expect(homeSizePx(zoom, laptop)).toBeGreaterThanOrEqual(sizePx(zoom, laptop));
    }
    expect(homeSizePx(4, laptop)).toBe(sizePx(4, laptop)); // the follow close-up
    expect(homeSizePx(7.3, laptop) / homeSizePx(7, laptop)).toBeCloseTo(2 ** 0.3, 9);
  });

  it('is capped above the team, so the elves can be seen up close', () => {
    expect(homeSizePx(12, laptop)).toBe(900 * 0.36);
    expect(homeSizePx(12, phone)).toBe(390 * 0.36);
    expect(homeSizePx(12, laptop)).toBeGreaterThan(1.7 * sizePx(12, laptop));
  });
});
