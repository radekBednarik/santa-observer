// The sleigh team's arrangement (FR-001, data-model.md "TeamLayout"): the sleigh (built by
// sleighModel.ts, specs/011) at the back, four pairs of reindeer, and Rudolph alone in front. Team space is the model space of
// placement.ts (+Z forward, +Y up, +X left), one unit long from the back of the sleigh to
// Rudolph's nose and centred on the origin, which is Santa's position on the map.
export type Triple = readonly [number, number, number];

export interface Placement {
  position: Triple;
  /** Uniform scale from the asset's source units. */
  scale: number;
  /** Rotation about +Y. */
  yawRad: number;
}

export interface TeamLayout {
  /** The built sleigh: centred at `position`, `scale` = its length in team units, facing +Z. */
  sleigh: Placement;
  /** Where the reins meet the harness of the pair nearest the sleigh (specs/011 FR-010). */
  harness: { left: Triple; right: Triple };
  /** Index 0 is Rudolph; 1..8 are the four pairs, front pair first. */
  reindeer: readonly Placement[];
  reindeerScale: number;
  /** Rudolph's nose in reindeer source units (bind pose), for the glowing sphere. */
  noseOffset: Triple;
}

/**
 * Source geometry of the reindeer file (specs/003-santa-3d-sleigh/assets.md): extent along the
 * forward axis, width and height in its own units, standing on y = 0. `withers` is the top of
 * its shoulders, where the harness sits.
 */
export const SOURCE = {
  reindeer: { back: -1.8, front: 3.04, width: 2.56, height: 5.38, withers: { z: 1.0, y: 3.0 } },
} as const;

// Proportions before normalising to a total length of 1.
const SLEIGH_LENGTH = 0.27;
const REINDEER_LENGTH = 0.13;
const HARNESS_GAP = 0.04;
const ROW_GAP = 0.02;
const PAIR_SPACING = 0.085;

export function teamLayout(): TeamLayout {
  const reindeerScale = REINDEER_LENGTH / (SOURCE.reindeer.front - SOURCE.reindeer.back);

  // Lay out from the back of the sleigh at z = 0, then centre and normalise.
  const sleighZ = SLEIGH_LENGTH / 2;
  let rowBack = SLEIGH_LENGTH + HARNESS_GAP;
  const rowZ: number[] = [];
  for (let row = 0; row < 5; row++) {
    rowZ.push(rowBack - SOURCE.reindeer.back * reindeerScale);
    rowBack += REINDEER_LENGTH + ROW_GAP;
  }
  const total = rowBack - ROW_GAP;
  const k = 1 / total;
  const z = (raw: number) => raw * k - 0.5;

  const pairs = rowZ.slice(0, 4).reverse(); // front pair first
  const reindeer: Placement[] = [
    { position: [0, 0, z(rowZ[4] ?? 0)], scale: reindeerScale * k, yawRad: 0 },
    ...pairs.flatMap((rz): Placement[] => [
      { position: [(PAIR_SPACING / 2) * k, 0, z(rz)], scale: reindeerScale * k, yawRad: 0 },
      { position: [(-PAIR_SPACING / 2) * k, 0, z(rz)], scale: reindeerScale * k, yawRad: 0 },
    ]),
  ];

  const deer = reindeerScale * k;
  const rearRow = rowZ[0] ?? 0;
  const harnessZ = z(rearRow) + SOURCE.reindeer.withers.z * deer;
  const harnessY = SOURCE.reindeer.withers.y * deer;
  const harnessX = (PAIR_SPACING / 2) * k;

  return {
    sleigh: { position: [0, 0, z(sleighZ)], scale: SLEIGH_LENGTH * k, yawRad: 0 },
    harness: {
      left: [harnessX, harnessY, harnessZ],
      right: [-harnessX, harnessY, harnessZ],
    },
    reindeer,
    reindeerScale: reindeerScale * k,
    noseOffset: [0, 3.45, 2.95],
  };
}
