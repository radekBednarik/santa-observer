// Smoke streaming from a jet's wingtip (specs/025 research R6). Every ring of the tube is where the
// wingtip was some seconds ago, blown back by the air rushing past the team, so the smoke bends
// where the jet turned. It depends on the encounter's own time only: a visitor who opens the app in
// the middle of an escort sees the complete trail.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, type Mesh } from 'three';
import type { Triple } from './layout.ts';

export const TRAIL_RINGS = 40;
/** Age of the oldest smoke, seconds. */
export const TRAIL_S = 4.5;
/** How fast smoke falls behind the team, team lengths per second. */
export const AIR_SPEED = 0.3;
const SIDES = 8;
const RADIUS = { start: 0.007, end: 0.06 } as const;
/** Puffs leave the wingtip this often, and bulge this much. */
const PUFF_HZ = 1.4;
const PUFF = 0.28;
const ALPHA = 0.8;

export interface TrailRing {
  center: Triple;
  radius: number;
  alpha: number;
}

/** Age of ring `k`, seconds: 0 at the wingtip. */
export const ringAge = (k: number) => (k / (TRAIL_RINGS - 1)) * TRAIL_S;

/** Ring `k` of the trail; `tipAt` gives the wingtip in team space at an elapsed time. */
export function trailRing(
  k: number,
  elapsedS: number,
  tipAt: (elapsedS: number) => Triple,
  puff: number = PUFF,
): TrailRing {
  const age = ringAge(k);
  const u = age / TRAIL_S;
  const tip = tipAt(elapsedS - age);
  // Tied to when the smoke left the wingtip, so the puffs travel back with it.
  const bulge = 1 + puff * Math.sin(2 * Math.PI * PUFF_HZ * (elapsedS - age));
  return {
    center: [tip[0], tip[1], tip[2] - AIR_SPEED * age],
    radius: (RADIUS.start + (RADIUS.end - RADIUS.start) * u ** 0.8) * bulge,
    alpha: ALPHA * (1 - u) ** 1.4,
  };
}

export interface SmokeTrail {
  mesh: Mesh;
  /** `tipAgo` gives the wingtip in team space `age` seconds ago. */
  update(tipAgo: (age: number) => Triple, elapsedS: number): void;
}

/** A trail; `make` turns its geometry into a mesh with a see-through, vertex-coloured material. */
export function createSmokeTrail(make: (geometry: BufferGeometry) => Mesh): SmokeTrail {
  const count = TRAIL_RINGS * SIDES;
  const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  // Opacity per ring, in the colour's fourth channel; it never changes.
  const colour = new BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  const index: number[] = [];
  for (let k = 0; k < TRAIL_RINGS; k++) {
    const { alpha } = trailRing(k, 0, () => [0, 0, 0]);
    for (let j = 0; j < SIDES; j++) {
      const v = k * SIDES + j;
      colour.setW(v, alpha);
      if (k === TRAIL_RINGS - 1) continue;
      const next = k * SIDES + ((j + 1) % SIDES);
      // Rings go backwards (-Z), corners anticlockwise seen from the front: faces look outwards.
      index.push(v, v + SIDES, next, next, v + SIDES, next + SIDES);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setIndex(index);
  return {
    mesh: make(geometry),
    update(tipAgo, elapsedS) {
      for (let k = 0; k < TRAIL_RINGS; k++) {
        const { center, radius } = trailRing(k, elapsedS, (t) => tipAgo(elapsedS - t));
        for (let j = 0; j < SIDES; j++) {
          const a = (j / SIDES) * 2 * Math.PI;
          position.setXYZ(
            k * SIDES + j,
            center[0] + radius * Math.cos(a),
            center[1] + radius * Math.sin(a),
            center[2],
          );
        }
      }
      position.needsUpdate = true;
    },
  };
}
