import { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { Triple } from './layout.ts';
import { AIR_SPEED, createSmokeTrail, TRAIL_RINGS, TRAIL_S, trailRing } from './smokeTrail.ts';

/** A wingtip swinging from side to side. */
const swinging = (t: number): Triple => [Math.sin(t), 0.1, 0.3];
const rings = (elapsedS: number, tip = swinging) =>
  Array.from({ length: TRAIL_RINGS }, (_, k) => trailRing(k, elapsedS, tip));

describe('trailRing (specs/025 FR-013, FR-015)', () => {
  it('starts at the wingtip and follows where it was, blown back by the air', () => {
    const at = rings(20);
    expect(at[0]?.center).toEqual(swinging(20));
    at.forEach(({ center }, k) => {
      const age = (k / (TRAIL_RINGS - 1)) * TRAIL_S;
      expect(center[0]).toBeCloseTo(Math.sin(20 - age), 9);
      expect(center[2]).toBeCloseTo(0.3 - AIR_SPEED * age, 9);
    });
  });

  it('is curved after a turn', () => {
    const at = rings(20);
    const [a, m, b] = [at[0], at[TRAIL_RINGS >> 1], at.at(-1)].map((r) => r?.center ?? [0, 0, 0]);
    expect(Math.abs((m?.[0] ?? 0) - ((a?.[0] ?? 0) + (b?.[0] ?? 0)) / 2)).toBeGreaterThan(0.1);
  });

  it('widens and fades to nothing', () => {
    const at = rings(20);
    expect(at.at(-1)?.radius).toBeGreaterThan(3 * (at[0]?.radius ?? 1));
    expect(at.at(-1)?.alpha).toBe(0);
    for (let k = 3; k < at.length; k++) {
      expect(at[k]?.alpha).toBeLessThanOrEqual(at[k - 1]?.alpha ?? 0);
    }
  });

  it('carries its puffs back with the smoke', () => {
    // The bulge emitted at one instant is found further back a moment later.
    const spacing = TRAIL_S / (TRAIL_RINGS - 1);
    const still = (): Triple => [0, 0, 0];
    const bulge = (k: number, t: number) => {
      const ring = trailRing(k, t, still);
      return ring.radius / trailRing(k, t, still, 0).radius;
    };
    expect(bulge(10 + 4, 20 + 4 * spacing)).toBeCloseTo(bulge(10, 20), 6);
    expect(bulge(10, 20)).not.toBeCloseTo(bulge(10, 20 + 3 * spacing), 2);
  });
});

describe('createSmokeTrail', () => {
  it('builds a tube that moves with the smoke', () => {
    const trail = createSmokeTrail((g) => new Mesh(g, new MeshBasicMaterial()));
    const position = trail.mesh.geometry.getAttribute('position');
    trail.update((age) => swinging(20 - age), 20);
    const before = Array.from(position.array);
    expect(before.every(Number.isFinite)).toBe(true);
    trail.update((age) => swinging(21 - age), 21);
    expect(Array.from(position.array)).not.toEqual(before);
    expect(trail.mesh.geometry.getAttribute('color').itemSize).toBe(4);
  });
});
