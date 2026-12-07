import { describe, expect, it } from 'vitest';
import {
  blendMatrices,
  globeModelMatrix,
  mercatorModelMatrix,
  mercatorX,
  multiply,
  type Mat4,
  type Vec4,
} from './placement.ts';
import { pxToGlobeUnits, pxToMercatorUnits, sizePx } from './size.ts';
import { createGiftPlacer, giftSizePx, type GiftFrame } from './visitedGifts.ts';

const viewport = { width: 1200, height: 800 };
// Any invertible-looking matrices will do: the placer must compose them like the sleigh does.
const main: Mat4 = [1.2, 0.1, 0, 0.01, -0.2, 0.9, 0.3, 0, 0.05, -0.4, 1.1, 0.2, 0.3, -0.1, 0.5, 1];
const fallback: Mat4 = [2, 0, 0, 0, 0, -2, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1];
const facingPrague: Vec4 = [0.39, 0.77, 0.5, 0]; // plane normal roughly through Prague

function frame(overrides: Partial<GiftFrame> = {}): GiftFrame {
  return {
    zoom: 3,
    centerLat: 50,
    centerLng: 14,
    sizePx: giftSizePx(3, viewport),
    mainMatrix: main,
    fallbackMatrix: fallback,
    transition: 1,
    clippingPlane: facingPrague,
    ...overrides,
  };
}

const close = (actual: ArrayLike<number>, expected: Mat4) => {
  for (let i = 0; i < 16; i++) expect(actual[i]).toBeCloseTo(expected[i] ?? 0, 5);
};

describe('giftSizePx (specs/011 FR-006)', () => {
  it('is small at world zoom, grows when zoomed in, and is always smaller than the sleigh', () => {
    expect(giftSizePx(1, viewport)).toBeGreaterThanOrEqual(6);
    expect(giftSizePx(1, viewport)).toBeLessThan(14);
    expect(giftSizePx(8, viewport)).toBeGreaterThan(giftSizePx(1, viewport));
    for (const zoom of [0, 1, 3, 6, 10, 16]) {
      expect(giftSizePx(zoom, viewport)).toBeLessThan(sizePx(zoom, viewport));
    }
  });
});

describe('createGiftPlacer (specs/011 FR-002, FR-007)', () => {
  const prague = { lng: 14.42, lat: 50.08 };
  const placer = createGiftPlacer([prague, { lng: -165, lat: -40 }]);

  it('stands a gift on its city on the globe, like the sleigh model is placed', () => {
    const f = frame();
    const out = new Float32Array(16);
    expect(placer.place(0, f, 1, out, 0)).toBe(true);
    const scale = pxToGlobeUnits(f.sizePx, f.zoom, f.centerLat);
    close(out, multiply(main, globeModelMatrix(prague.lng, prague.lat, 0, scale, 0)));
  });

  it('blends with the mercator placement during the globe-to-map transition', () => {
    const f = frame({ transition: 0.4, zoom: 9, sizePx: giftSizePx(9, viewport) });
    const out = new Float32Array(16);
    expect(placer.place(0, f, 1, out, 0)).toBe(true);
    const globe = multiply(
      main,
      globeModelMatrix(prague.lng, prague.lat, 0, pxToGlobeUnits(f.sizePx, 9, f.centerLat), 0),
    );
    const merc = multiply(
      fallback,
      mercatorModelMatrix(
        prague.lng,
        prague.lat,
        0,
        mercatorX(f.centerLng),
        pxToMercatorUnits(f.sizePx, 9),
        0,
      ),
    );
    close(out, blendMatrices(globe, merc, 0.4));
  });

  it('uses the mercator placement alone once the transition is over', () => {
    const f = frame({ transition: 0, zoom: 12, sizePx: giftSizePx(12, viewport) });
    const out = new Float32Array(16);
    expect(placer.place(0, f, 1, out, 0)).toBe(true);
    close(
      out,
      multiply(
        main,
        mercatorModelMatrix(
          prague.lng,
          prague.lat,
          0,
          mercatorX(f.centerLng),
          pxToMercatorUnits(f.sizePx, 12),
          0,
        ),
      ),
    );
  });

  it('hides a gift on the far side of the globe', () => {
    expect(placer.place(1, frame(), 1, new Float32Array(16), 0)).toBe(false);
  });

  it('shrinks gifts nearer the camera than the map centre, so none outgrows the sleigh (FR-006)', () => {
    const plain = new Float32Array(16);
    placer.place(0, frame(), 1, plain, 0);
    const w = plain[15]!; // clip w of the gift's base
    const near = new Float32Array(16);
    placer.place(0, frame({ referenceW: w * 2 }), 1, near, 0);
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      expect(near[i]).toBeCloseTo(plain[i]! * 0.5, 5);
    }
    for (const i of [12, 13, 14, 15]) expect(near[i]).toBeCloseTo(plain[i]!, 5);
    // Farther than the centre: left as it is (perspective already makes it smaller).
    const far = new Float32Array(16);
    placer.place(0, frame({ referenceW: w / 2 }), 1, far, 0);
    close(far, Array.from(plain));
  });

  it('measures the clip depth of the map centre', () => {
    const f = frame();
    const out = new Float32Array(16);
    const centre = createGiftPlacer([{ lng: f.centerLng, lat: f.centerLat }]);
    centre.place(0, f, 1, out, 0);
    expect(placer.centreW(f)).toBeCloseTo(out[15]!, 5);
  });

  it('scales a popping gift and writes at the given offset', () => {
    const out = new Float32Array(32);
    placer.place(0, frame(), 2, out, 16);
    const single = new Float32Array(16);
    placer.place(0, frame(), 1, single, 0);
    // The scale is in the rotation columns; the translation column is unchanged.
    expect(out[16]! / single[0]!).toBeCloseTo(2, 4);
    expect(out[28]).toBeCloseTo(single[12]!, 5);
  });
});
