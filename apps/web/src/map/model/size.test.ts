import { describe, expect, it } from 'vitest';
import {
  BASE_PX,
  HOME_MIN_UNIT_PX,
  HOME_UNIT_KM,
  homeSizePx,
  pxToGlobeUnits,
  pxToMercatorUnits,
  sizePx,
} from './size.ts';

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

describe('homeSizePx (specs/014 FR-010: map-sized home)', () => {
  const kmPerPx = (zoom: number, lat: number) => pxToGlobeUnits(1, zoom, lat) * 6371;

  it('has a real-world size: it grows and shrinks exactly with the map', () => {
    const a = homeSizePx(7, laptop, 31.7);
    const b = homeSizePx(8, laptop, 31.7);
    expect(b / a).toBeCloseTo(2, 9);
    expect(a * kmPerPx(7, 31.7)).toBeCloseTo(HOME_UNIT_KM, 9);
  });

  it('stays a small part of a one-country view', () => {
    // Israel and its neighbours filling a laptop screen: about 0.6 km per pixel.
    const zoom = 7.3;
    expect(kmPerPx(zoom, 31.7)).toBeGreaterThan(0.4);
    expect(homeSizePx(zoom, laptop, 31.7)).toBeLessThan(0.1 * 900);
  });

  it('keeps a small marker size when zoomed far out', () => {
    expect(homeSizePx(1.5, laptop, 31.7)).toBe(HOME_MIN_UNIT_PX);
    expect(HOME_MIN_UNIT_PX).toBeLessThan(BASE_PX / 2);
  });

  it('stops at about a third of the screen when zoomed far in', () => {
    expect(homeSizePx(16, laptop, 31.7)).toBe(0.36 * 900);
    expect(homeSizePx(16, phone, 31.7)).toBe(0.36 * 390);
  });

  it('is the same size for the same globe view at the pole and in Bethlehem', () => {
    // MapLibre raises the zoom near a pole for the same globe size: the home follows the globe.
    const shift = Math.log2(
      Math.cos((31.7 * Math.PI) / 180) / Math.cos((85.051129 * Math.PI) / 180),
    );
    expect(homeSizePx(5, laptop, 90)).toBeCloseTo(homeSizePx(5 + shift, laptop, 31.7), 6);
  });
});
