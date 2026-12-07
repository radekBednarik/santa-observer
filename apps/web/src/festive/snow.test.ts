import { describe, expect, it } from 'vitest';
import { createFlakes, flakeCount, MAX_STEP_MS, stepFlakes } from './snow.ts';

describe('flakeCount (specs/011 FR-025)', () => {
  it('keeps the snow gentle: 80 flakes, 40 on narrow screens', () => {
    expect(flakeCount(1280)).toBe(80);
    expect(flakeCount(600)).toBe(80);
    expect(flakeCount(599)).toBe(40);
  });
});

describe('createFlakes', () => {
  const flakes = createFlakes(7, 1000, 800);

  it('is deterministic for a seed', () => {
    expect(createFlakes(7, 1000, 800)).toEqual(flakes);
    expect(createFlakes(8, 1000, 800)).not.toEqual(flakes);
  });

  it('makes small, soft flakes spread over the screen', () => {
    expect(flakes).toHaveLength(80);
    for (const f of flakes) {
      expect(f.r).toBeGreaterThanOrEqual(1);
      expect(f.r).toBeLessThanOrEqual(3);
      expect(f.alpha).toBeGreaterThanOrEqual(0.45);
      expect(f.alpha).toBeLessThanOrEqual(0.9);
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThanOrEqual(1000);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThanOrEqual(800);
    }
  });

  it('lets every flake take 8 to 16 seconds to cross the screen', () => {
    for (const f of flakes) {
      const seconds = 800 / f.speed;
      expect(seconds).toBeGreaterThanOrEqual(8);
      expect(seconds).toBeLessThanOrEqual(16);
    }
  });
});

describe('stepFlakes', () => {
  it('moves flakes down and wraps them to the top, in place', () => {
    const flakes = createFlakes(1, 400, 300);
    const first = flakes[0]!;
    const y0 = first.y;
    stepFlakes(flakes, 50, 400, 300);
    expect(flakes[0]).toBe(first);
    expect(first.y).toBeGreaterThan(y0);
    first.y = 299.9;
    for (let i = 0; i < 40; i++) stepFlakes(flakes, 50, 400, 300);
    expect(first.y).toBeLessThan(300);
    expect(first.y).toBeGreaterThanOrEqual(-first.r * 2);
  });

  it('caps a long pause so snow never jumps', () => {
    const a = createFlakes(3, 400, 300);
    const b = createFlakes(3, 400, 300);
    stepFlakes(a, 10_000, 400, 300);
    stepFlakes(b, MAX_STEP_MS, 400, 300);
    expect(a).toEqual(b);
  });
});
