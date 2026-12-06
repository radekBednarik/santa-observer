import { describe, expect, it } from 'vitest';
import { animationFrame } from './animation.ts';

describe('animationFrame (FR-009, FR-010, data-model.md "AnimationFrame")', () => {
  it('holds still in low quality, with a steady full nose glow', () => {
    for (const t of [0, 123, 98_765]) {
      expect(animationFrame('low', t)).toEqual({ clipTime: 0, bob: 0, noseGlow: 1 });
    }
  });

  it('runs the clip on the frame clock in high quality', () => {
    expect(animationFrame('high', 2500).clipTime).toBeCloseTo(2.5, 12);
  });

  it('bobs the sleigh by at most 4 % of the team length, with a 1.6 s period', () => {
    expect(animationFrame('high', 400).bob).toBeCloseTo(0.04, 12);
    expect(animationFrame('high', 1200).bob).toBeCloseTo(-0.04, 12);
    expect(animationFrame('high', 1600).bob).toBeCloseTo(0, 12);
  });

  it('pulses the nose between 0.65 and 1 with a 1.2 s period', () => {
    expect(animationFrame('high', 300).noseGlow).toBeCloseTo(1, 12);
    expect(animationFrame('high', 900).noseGlow).toBeCloseTo(0.65, 12);
    for (let t = 0; t < 2400; t += 37) {
      const { noseGlow } = animationFrame('high', t);
      expect(noseGlow).toBeGreaterThanOrEqual(0.65 - 1e-12);
      expect(noseGlow).toBeLessThanOrEqual(1 + 1e-12);
    }
  });
});
