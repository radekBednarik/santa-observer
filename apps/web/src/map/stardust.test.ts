import { describe, expect, it } from 'vitest';
import { LIGHTS_HEIGHT, LIGHTS_WIDTH } from './lights.ts';
import {
  cachedStardustFrame,
  SPARKLE_X,
  sparkleLevel,
  STARDUST_IMAGE,
  stardustFrame,
} from './stardust.ts';

const pixel = (frame: ReturnType<typeof stardustFrame>, x: number, y: number) => {
  const i = (y * frame.width + x) * 4;
  return Array.from(frame.data.slice(i, i + 4));
};

describe('golden stardust trail (specs/012 FR-015, research R5)', () => {
  it('paints one tile of the line pattern, the size of the lights tile', () => {
    const frame = stardustFrame(0, false);
    expect(STARDUST_IMAGE).toBe('stardust');
    expect(frame.width).toBe(LIGHTS_WIDTH);
    expect(frame.height).toBe(LIGHTS_HEIGHT);
    expect(frame.data).toHaveLength(LIGHTS_WIDTH * LIGHTS_HEIGHT * 4);
  });

  it('is a warm white ribbon fading to gold at its edges and clear outside', () => {
    const frame = stardustFrame(0, true);
    // Between sparkles (x = 0 lies half-way between the first two copies).
    const [r, g, b, a] = pixel(frame, 0, 20);
    expect(r).toBeGreaterThan(245);
    expect(g).toBeGreaterThan(235);
    expect(b).toBeGreaterThan(180);
    expect(a).toBeGreaterThan(200);
    const edge = pixel(frame, 0, 26);
    expect(edge[0]! - edge[2]!).toBeGreaterThan(80);
    expect(edge[3]).toBeLessThan(a!);
    expect(pixel(frame, 0, 0)[3]).toBe(0);
    expect(pixel(frame, 0, LIGHTS_HEIGHT - 1)[3]).toBe(0);
  });

  it('uses only warm white and gold: never red, green or blue', () => {
    for (const step of [0, 1, 5]) {
      const frame = stardustFrame(step, false);
      for (let i = 0; i < frame.data.length; i += 4) {
        if ((frame.data[i + 3] ?? 0) === 0) continue;
        const [r = 0, g = 0, b = 0] = frame.data.slice(i, i + 3);
        expect(r).toBeGreaterThanOrEqual(g);
        expect(g).toBeGreaterThanOrEqual(b);
      }
    }
  });

  it('lets the brightest sparkle drift forward, towards Ježíšek', () => {
    const brightest = (step: number) => {
      let best = 0;
      SPARKLE_X.forEach((_, i) => {
        if (sparkleLevel(i, step, false) > sparkleLevel(best, step, false)) best = i;
      });
      return best;
    };
    for (let step = 0; step < 12; step++) {
      expect(brightest(step + 1)).toBe((brightest(step) + 1) % SPARKLE_X.length);
    }
    expect(stardustFrame(1, false).data).not.toEqual(stardustFrame(0, false).data);
  });

  it('is still under reduced motion or low quality', () => {
    expect(stardustFrame(3, true).data).toEqual(stardustFrame(0, true).data);
    expect(cachedStardustFrame(9, true)).toBe(cachedStardustFrame(2, true));
  });

  it('paints each animation frame once', () => {
    expect(cachedStardustFrame(4, false)).toBe(cachedStardustFrame(4, false));
    expect(cachedStardustFrame(4, false).data).toEqual(stardustFrame(4, false).data);
  });
});
