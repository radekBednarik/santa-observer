import { describe, expect, it } from 'vitest';
import { bulbGlow, elfPose, idleSway, SMOKE_PUFFS, smokePuff } from './homeAnimation.ts';
import { homeLayout, type SantaHomeLayout } from './homeLayout.ts';

const layout = homeLayout('santa') as SantaHomeLayout;
const TIMES = Array.from({ length: 400 }, (_, i) => i * 0.137);

describe('home ambient animation (specs/014 research R7)', () => {
  it('rises and fades every smoke puff, staggered', () => {
    for (const t of TIMES) {
      for (let i = 0; i < SMOKE_PUFFS; i++) {
        const puff = smokePuff(t, i, false);
        expect(puff.rise).toBeGreaterThanOrEqual(0);
        expect(puff.rise).toBeLessThan(1);
        expect(puff.opacity).toBeGreaterThanOrEqual(0);
        expect(puff.opacity).toBeLessThanOrEqual(1);
        expect(puff.scale).toBeGreaterThan(0);
      }
    }
    expect(smokePuff(1, 0, false).rise).not.toBeCloseTo(smokePuff(1, 1, false).rise, 3);
    expect(smokePuff(0, 0, false).rise).not.toBeCloseTo(smokePuff(1.3, 0, false).rise, 3);
  });

  it('twinkles the tree lights between dim and bright', () => {
    const values = TIMES.map((t) => bulbGlow(t, 3, false));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.3);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
    expect(bulbGlow(2, 1, false)).not.toBeCloseTo(bulbGlow(2, 2, false), 3);
  });

  it('walks each elf on its loop on the island', () => {
    for (let i = 0; i < 3; i++) {
      const loop = layout.elfLoops[i];
      if (!loop) throw new Error('missing loop');
      for (const t of TIMES) {
        const elf = elfPose(t, i, layout, false);
        const r = Math.hypot(elf.position[0] - loop.centre[0], elf.position[2] - loop.centre[2]);
        expect(r).toBeCloseTo(loop.radius, 9);
        expect(elf.position[1]).toBeGreaterThanOrEqual(layout.island.top);
        expect(elf.position[1]).toBeLessThan(layout.island.top + 0.03);
      }
      expect(elfPose(0, i, layout, false).position).not.toEqual(
        elfPose(1, i, layout, false).position,
      );
    }
  });

  it('sways the parked reindeer gently, each in its own time', () => {
    for (const t of TIMES) {
      const sway = idleSway(t, 4, false);
      expect(Math.abs(sway.yawRad)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(sway.nodRad)).toBeLessThanOrEqual(0.15);
    }
    expect(idleSway(3, 1, false).yawRad).not.toBeCloseTo(idleSway(3, 2, false).yawRad, 4);
  });

  it('holds everything still under reduced motion or low quality (FR-011, FR-012)', () => {
    for (const t of [0, 1.7, 9.3]) {
      expect(smokePuff(t, 2, true)).toEqual(smokePuff(0, 2, true));
      expect(bulbGlow(t, 2, true)).toBe(bulbGlow(0, 2, true));
      expect(elfPose(t, 1, layout, true)).toEqual(elfPose(0, 1, layout, true));
      expect(idleSway(t, 5, true)).toEqual({ yawRad: 0, nodRad: 0 });
    }
  });
});
