// Where everything stands at home (specs/014 research R2, R5; data-model.md "HomeLayout").
//
// Home-frame coordinates in team units: the team's model space at the home point with the
// departure heading (+Z forward along the first flight, +X left, +Y up), one unit = the team's
// length, the origin = the team's flight pose at departure. The island floats behind the origin,
// so the team runs over its front edge and glides down onto its flight path.
import { teamLayout } from '../model/layout.ts';

export type Triple = readonly [number, number, number];

export interface Pose {
  position: Triple;
  /** Rotation about +Y; 0 faces +Z (the first flight). */
  yawRad: number;
}

/** A building's base: centre of its floor, and its width (x), height to the ridge (y), depth (z). */
export interface Footprint {
  centre: Triple;
  size: Triple;
}

export interface Island {
  /** Centre of the top surface. */
  centre: Triple;
  radius: number;
  /** Height of the top surface above the flight pose. */
  top: number;
  /** Lowest point of the rocky (or cloudy) underside. */
  bottom: number;
}

export interface SantaHomeLayout {
  kind: 'santa';
  island: Island;
  /** The carrier pose where the team lines up before lift-off. */
  yard: Pose;
  garage: Footprint;
  house: Footprint;
  stables: Footprint;
  tree: Footprint;
  /** One stall per reindeer, by `teamLayout().reindeer` index (0 = Rudolph). */
  stalls: readonly Pose[];
  sleighParked: Pose;
  chimneyTop: Triple;
  elfLoops: readonly { centre: Triple; radius: number }[];
  /** Everyone leaving a building first walks straight out to this z, then turns. */
  exitZ: number;
}

export interface JezisekHomeLayout {
  kind: 'jezisek';
  island: Island;
  stable: Footprint;
  /** The carrier pose while he rests inside the stable. */
  figureRest: Pose;
  /** The carrier pose just outside the open front, before he glides off. */
  doorway: Pose;
  /** Where the angels rest: one on the roof ridge, one in the yard (home frame). */
  angelRest: readonly [Triple, Triple];
  star: Triple;
}

export type HomeLayout = SantaHomeLayout | JezisekHomeLayout;

/** Thickness of the snowy (or cloudy) rim at full radius, below the top surface. */
export const RIM = 0.05;

/**
 * Radius of the island's underside at height `y` (0 above the top or below the bottom): a full
 * rim just under the top, then a bowl narrowing to a point at the bottom. The rock and cloud are
 * built from this profile, and the choreography is tested to stay outside it.
 */
export function undersideRadius(island: Island, y: number): number {
  if (y > island.top || y < island.bottom) return 0;
  if (y >= island.top - RIM) return island.radius;
  const t = (y - island.bottom) / (island.top - RIM - island.bottom);
  return island.radius * t * t;
}

const SANTA_TOP = 0.8;
const SANTA_RADIUS = 1.4;
const SANTA_CENTRE_Z = -2.8;
/** Buildings: fronts in a line, facing the yard. */
const FRONT_Z = -2.7;
const DEPTH = 0.6;
const BACK_CENTRE_Z = FRONT_Z - DEPTH / 2;
const STALL_WIDTH = 0.088;

function santaLayout(): SantaHomeLayout {
  const top = SANTA_TOP;
  const at = (x: number, z: number): Triple => [x, top, z];
  const stables: Footprint = {
    centre: at(-0.77, BACK_CENTRE_Z),
    size: [STALL_WIDTH * 9, 0.3, DEPTH],
  };
  const firstStall = stables.centre[0] - stables.size[0] / 2 + STALL_WIDTH / 2;
  // Rudolph in the stall nearest the yard's centre, then the pairs.
  const stalls = teamLayout().reindeer.map((_, i): Pose => ({
    position: at(firstStall + STALL_WIDTH * (8 - i), BACK_CENTRE_Z),
    yawRad: 0,
  }));
  const house: Footprint = { centre: at(0.05, BACK_CENTRE_Z - 0.02), size: [0.6, 0.62, 0.56] };
  return {
    kind: 'santa',
    island: { centre: at(0, SANTA_CENTRE_Z), radius: SANTA_RADIUS, top, bottom: 0.1 },
    yard: { position: at(0, -2.0), yawRad: 0 },
    garage: { centre: at(0.78, BACK_CENTRE_Z), size: [0.42, 0.36, DEPTH] },
    house,
    stables,
    tree: { centre: at(0.8, -1.95), size: [0.2, 0.42, 0.2] },
    stalls,
    sleighParked: { position: at(0.78, BACK_CENTRE_Z), yawRad: 0 },
    chimneyTop: [house.centre[0] + 0.16, top + house.size[1] + 0.06, house.centre[2] - 0.08],
    elfLoops: [
      { centre: at(0.5, -1.8), radius: 0.1 },
      { centre: at(-0.5, -2.0), radius: 0.12 },
      { centre: at(-0.95, -2.45), radius: 0.09 },
    ],
    exitZ: -2.55,
  };
}

const JEZISEK_TOP = 0.7;

function jezisekLayout(): JezisekHomeLayout {
  const top = JEZISEK_TOP;
  const at = (x: number, z: number): Triple => [x, top, z];
  const stable: Footprint = { centre: at(0, -1.85), size: [0.9, 0.72, 0.6] };
  return {
    kind: 'jezisek',
    island: { centre: at(0, -1.5), radius: 1.0, top, bottom: 0.15 },
    stable,
    figureRest: { position: at(0, -1.8), yawRad: 0 },
    doorway: { position: [0, top + 0.1, -1.2], yawRad: 0 },
    angelRest: [[0.18, top + stable.size[1] + 0.01, stable.centre[2]], at(-0.62, -1.4)],
    star: [0, top + stable.size[1] + 0.55, stable.centre[2]],
  };
}

export function homeLayout(kind: 'santa' | 'jezisek'): HomeLayout {
  return kind === 'santa' ? santaLayout() : jezisekLayout();
}
