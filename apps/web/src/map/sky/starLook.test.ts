import { describe, expect, it } from 'vitest';
import { starAlpha, starColor, starSize, twinkle, twinkleFactor } from './starLook.ts';

describe('starSize and starAlpha', () => {
  const mags = [-1.46, 0, 1, 2, 3, 4, 5, 6];

  it('grow with brightness', () => {
    for (let i = 1; i < mags.length; i++) {
      expect(starSize(mags[i - 1] ?? 0)).toBeGreaterThan(starSize(mags[i] ?? 0));
      expect(starAlpha(mags[i - 1] ?? 0)).toBeGreaterThan(starAlpha(mags[i] ?? 0));
    }
  });

  it('stay subtle: faint stars barely visible, bright ones a few pixels at most', () => {
    expect(starAlpha(6)).toBeCloseTo(0.3, 5);
    expect(starAlpha(-1.5)).toBeCloseTo(1, 5);
    expect(starAlpha(-3)).toBe(1);
    expect(starSize(6)).toBeCloseTo(1.3, 5);
    expect(starSize(-3)).toBeLessThanOrEqual(3.5);
  });
});

describe('starColor', () => {
  const ratio = ([r, , b]: readonly number[]) => (r ?? 0) / (b ?? 1);

  it('makes hot stars bluish, cool stars orange-red', () => {
    const rigel = starColor(-0.03);
    const sun = starColor(0.65);
    const betelgeuse = starColor(1.85);
    expect(ratio(rigel)).toBeLessThan(1);
    expect(ratio(sun)).toBeGreaterThan(ratio(rigel));
    expect(ratio(betelgeuse)).toBeGreaterThan(ratio(sun));
    expect(ratio(betelgeuse)).toBeGreaterThan(1.3);
  });

  it('stays natural: muted towards white, every channel in [0.4, 1]', () => {
    for (const bv of [-0.4, 0, 0.6, 1.5, 3.9]) {
      for (const channel of starColor(bv)) {
        expect(channel).toBeGreaterThanOrEqual(0.4);
        expect(channel).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('twinkle', () => {
  it('picks about one star in five, the same ones every time', () => {
    const picked = Array.from({ length: 5_000 }, (_, i) => twinkle(i).period > 0).filter(Boolean);
    expect(picked.length).toBeGreaterThan(850);
    expect(picked.length).toBeLessThan(1_150);
    expect(twinkle(123)).toEqual(twinkle(123));
  });

  it('gives slow cycles of 2 to 6 seconds', () => {
    for (let i = 0; i < 2_000; i++) {
      const { period, phase } = twinkle(i);
      if (period === 0) continue;
      expect(period).toBeGreaterThanOrEqual(2);
      expect(period).toBeLessThanOrEqual(6);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(2 * Math.PI);
    }
  });
});

describe('twinkleFactor', () => {
  it('dims a twinkling star by at most 25 %, never brightens it', () => {
    for (let t = 0; t < 12; t += 0.05) {
      const factor = twinkleFactor(t, 3.7, 1.2);
      expect(factor).toBeGreaterThanOrEqual(0.75);
      expect(factor).toBeLessThanOrEqual(1);
    }
  });

  it('leaves a steady star alone', () => {
    expect(twinkleFactor(4.2, 0, 0)).toBe(1);
  });
});
