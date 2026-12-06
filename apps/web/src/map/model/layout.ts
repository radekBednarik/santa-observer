// The sleigh team's arrangement (FR-001, data-model.md "TeamLayout"): the sleigh with Santa at the
// back, four pairs of reindeer, and Rudolph alone in front. Team space is the model space of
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
  sleigh: Placement;
  santa: Placement;
  /** Index 0 is Rudolph; 1..8 are the four pairs, front pair first. */
  reindeer: readonly Placement[];
  reindeerScale: number;
  /** Rudolph's nose in reindeer source units (bind pose), for the glowing sphere. */
  noseOffset: Triple;
}

/**
 * Source geometry of the asset files (specs/003-santa-3d-sleigh/assets.md): extent along the
 * forward axis, width and height, in each file's own units. All three stand on y = 0.
 */
export const SOURCE = {
  sleigh: { back: -0.5, front: 0.5, width: 0.625, floor: 0.08 },
  reindeer: { back: -1.8, front: 3.04, width: 2.56, height: 5.38 },
  santa: { height: 2.77 },
} as const;

// Proportions before normalising to a total length of 1.
const SLEIGH_LENGTH = 0.27;
const REINDEER_LENGTH = 0.13;
const SANTA_HEIGHT = 0.15;
const HARNESS_GAP = 0.04;
const ROW_GAP = 0.02;
const PAIR_SPACING = 0.085;

export function teamLayout(): TeamLayout {
  const sleighScale = SLEIGH_LENGTH / (SOURCE.sleigh.front - SOURCE.sleigh.back);
  const reindeerScale = REINDEER_LENGTH / (SOURCE.reindeer.front - SOURCE.reindeer.back);
  const santaScale = SANTA_HEIGHT / SOURCE.santa.height;

  // Lay out from the back of the sleigh at z = 0, then centre and normalise.
  const sleighZ = -SOURCE.sleigh.back * sleighScale;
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

  return {
    sleigh: { position: [0, 0, z(sleighZ)], scale: sleighScale * k, yawRad: 0 },
    santa: {
      position: [0, SOURCE.sleigh.floor * sleighScale * k, z(sleighZ - 0.02)],
      scale: santaScale * k,
      // santa.glb faces +X; turn it to face +Z.
      yawRad: -Math.PI / 2,
    },
    reindeer,
    reindeerScale: reindeerScale * k,
    noseOffset: [0, 3.45, 2.95],
  };
}
