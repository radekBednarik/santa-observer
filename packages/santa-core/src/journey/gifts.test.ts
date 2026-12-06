import { describe, expect, it } from 'vitest';
import { insideSpan, scaleStopGifts, spanOverlap, STOP_SHARE } from './gifts.ts';

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

describe('scaleStopGifts', () => {
  it('splits the total exactly, in proportion, with whole numbers', () => {
    const scaled = scaleStopGifts([1, 2, 3, 4], 1_000_003);
    expect(sum(scaled)).toBe(1_000_003);
    expect(scaled.every(Number.isInteger)).toBe(true);
    expect(scaled[3]! / scaled[0]!).toBeCloseTo(4, 4);
  });

  it('gives leftover units to the largest remainders, lower index first on ties', () => {
    expect(scaleStopGifts([1, 1, 1], 4)).toEqual([2, 1, 1]);
    expect(scaleStopGifts([1, 2], 4)).toEqual([1, 3]); // 1.33 / 2.67 -> 1, 3
  });

  it('keeps zero weights at zero', () => {
    expect(scaleStopGifts([0, 5, 0, 5], 11)).toEqual([0, 6, 0, 5]);
  });

  it('splits evenly when every weight is zero', () => {
    expect(scaleStopGifts([0, 0, 0], 7)).toEqual([3, 2, 2]);
  });

  it('is idempotent: scaling already scaled counts to their own sum changes nothing', () => {
    const once = scaleStopGifts([39, 1_234_567, 98_765, 4_321], 4_150_000_000);
    expect(scaleStopGifts(once, 4_150_000_000)).toEqual(once);
  });

  it('works at world scale without precision loss', () => {
    const weights = Array.from({ length: 340 }, (_, i) => (i * 7919) % 100_003);
    const scaled = scaleStopGifts(weights, 4_150_000_000);
    expect(sum(scaled)).toBe(4_150_000_000);
  });

  it('rejects invalid input', () => {
    expect(() => scaleStopGifts([1, -1], 10)).toThrow(RangeError);
    expect(() => scaleStopGifts([1], 1.5)).toThrow(RangeError);
    expect(() => scaleStopGifts([], 10)).toThrow(RangeError);
  });

  it('uses a half share for stops', () => {
    expect(STOP_SHARE).toBe(0.5);
  });
});

describe('spanOverlap', () => {
  const spans = [
    [0.1, 0.3],
    [0.5, 0.6],
  ] as const;

  it('measures the land fraction of [0, upTo]', () => {
    expect(spanOverlap(spans, 0)).toBe(0);
    expect(spanOverlap(spans, 0.1)).toBe(0);
    expect(spanOverlap(spans, 0.2)).toBeCloseTo(0.1, 12);
    expect(spanOverlap(spans, 0.4)).toBeCloseTo(0.2, 12);
    expect(spanOverlap(spans, 0.55)).toBeCloseTo(0.25, 12);
    expect(spanOverlap(spans, 1)).toBeCloseTo(0.3, 12);
  });

  it('clamps upTo to 0..1', () => {
    expect(spanOverlap(spans, -1)).toBe(0);
    expect(spanOverlap(spans, 2)).toBeCloseTo(0.3, 12);
  });

  it('is zero without spans', () => {
    expect(spanOverlap([], 1)).toBe(0);
  });
});

describe('insideSpan', () => {
  const spans = [[0.1, 0.3]] as const;
  it('is half-open [start, end)', () => {
    expect(insideSpan(spans, 0.05)).toBe(false);
    expect(insideSpan(spans, 0.1)).toBe(true);
    expect(insideSpan(spans, 0.2)).toBe(true);
    expect(insideSpan(spans, 0.3)).toBe(false);
    expect(insideSpan([], 0.5)).toBe(false);
  });
});
