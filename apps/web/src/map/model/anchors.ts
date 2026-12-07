// Key points of the built sleigh (specs/011 data-model.md "SleighAnchors"), in team space. Pure
// and free of three.js, so the falling gifts (gifts.ts, in the main bundle) can use the sack
// without loading the 3D code. sleighModel.ts builds the meshes around these same points.
import type { TeamLayout, Triple } from './layout.ts';

/**
 * The sleigh is designed in its own units: one unit long from its back (z = -0.5) to the tip of
 * its front scroll (z = +0.5), +Y up from the bottom of the runners, +X to the left.
 */
export const LOCAL = {
  benchTop: [0, 0.32, 0.11],
  hip: [0, 0.35, 0.1],
  hands: { left: [0.065, 0.45, 0.29], right: [-0.065, 0.45, 0.29] },
  /** The body's top edge, where the bench, sack and gift pile stand. */
  deck: [0, 0.28, 0],
  sackCentre: [0, 0.48, -0.25],
  sackTop: [0, 0.74, -0.25],
} as const satisfies Record<string, unknown>;

export interface SleighAnchors {
  benchTop: Triple;
  hip: Triple;
  hands: { left: Triple; right: Triple };
  harness: { left: Triple; right: Triple };
  sackCentre: Triple;
  sackTop: Triple;
}

/** Sleigh units → team space. */
export function toTeam(layout: TeamLayout, point: Triple): Triple {
  const k = layout.sleigh.scale;
  const [x0, y0, z0] = layout.sleigh.position;
  return [x0 + point[0] * k, y0 + point[1] * k, z0 + point[2] * k];
}

export function sleighAnchors(layout: TeamLayout): SleighAnchors {
  const at = (point: Triple) => toTeam(layout, point);
  return {
    benchTop: at(LOCAL.benchTop),
    hip: at(LOCAL.hip),
    hands: { left: at(LOCAL.hands.left), right: at(LOCAL.hands.right) },
    harness: layout.harness,
    sackCentre: at(LOCAL.sackCentre),
    sackTop: at(LOCAL.sackTop),
  };
}
