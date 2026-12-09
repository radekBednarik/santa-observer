// The roll-out and the landing as plain numbers (specs/014 research R4, R5; data-model.md
// "Choreography"): where the whole team (the carrier) and each of its parts are at a point of the
// home phase. Pure and tested; the three.js layer only copies these numbers onto objects.
//
// Positions are in the home frame (homeLayout.ts). Part poses are relative to the carrier, the
// way they are drawn: the carrier is the team's root, the parts its children. Paths are worked
// out in the home frame and then expressed relative to the carrier.
import { teamLayout } from '../model/layout.ts';
import type { HomePhase } from './homePhase.ts';
import type { HomeLayout, JezisekHomeLayout, Pose, SantaHomeLayout, Triple } from './homeLayout.ts';

type Vec = [number, number, number];

export interface PartPose {
  position: Vec;
  yawRad: number;
  /** Moving on foot (or runners) right now: the gallop plays slowly. */
  walking: boolean;
}

export interface HomePose {
  /** False while away: the team is drawn in flight as before, not at home. */
  teamAtHome: boolean;
  carrier: { position: Vec; yawRad: number };
  /** Garage and stable doors: 0 closed, 1 open. */
  doors: number;
  /** Santa's sleigh, relative to the carrier; null for Ježíšek. */
  sleigh: PartPose | null;
  /** Santa's reindeer by `teamLayout().reindeer` index; empty for Ježíšek. */
  reindeer: PartPose[];
  /** Ježíšek's angels: offsets from their flight places (ANGEL_FLIGHT), in the carrier frame. */
  angels: [Vec, Vec];
  /** Angel wings: 0 spread (flying), 1 folded (resting). */
  wingsFolded: number;
  /**
   * How far the carrier is through the glide between home and flight: 0 on the island, 1 in the
   * flight pose. The layer blends the home's size into the team's own with it.
   */
  flight: number;
}

/** Where the angels fly beside Ježíšek (jezisekModel.ts places them here). */
export const ANGEL_FLIGHT: readonly [Triple, Triple] = [
  [0.22, 0.02, -0.08],
  [-0.22, 0.02, -0.08],
];

const RAD = Math.PI / 180;

/** A heading turned clockwise by `deltaDeg` is a yaw of minus that about +Y (+X is the left). */
export const headingToYawRad = (deltaDeg: number): number => -deltaDeg * RAD;

/** A point of the carrier's frame in the home frame: rotated about +Y, then moved. */
export function toWorld(carrier: { position: Triple; yawRad: number }, local: Triple): Vec {
  const c = Math.cos(carrier.yawRad);
  const s = Math.sin(carrier.yawRad);
  const [x, y, z] = local;
  return [
    carrier.position[0] + x * c + z * s,
    carrier.position[1] + y,
    carrier.position[2] - x * s + z * c,
  ];
}

function toLocal(carrier: { position: Triple; yawRad: number }, world: Triple): Vec {
  const c = Math.cos(carrier.yawRad);
  const s = Math.sin(carrier.yawRad);
  const dx = world[0] - carrier.position[0];
  const dz = world[2] - carrier.position[2];
  return [dx * c - dz * s, world[1] - carrier.position[1], dx * s + dz * c];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** Eased progress through the window [a, b] of the phase. */
const span = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a: number, b: number, t: number) => a + wrap(b - a) * t;
const lerp = (a: Triple, b: Triple, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * From a start pose on the island to the flight pose at the origin, `t` 0 → 1: level along the
 * island top until `zDescend`, where the team is past the island's edge, then gliding down. The
 * distance to the flight pose shrinks all the way.
 */
function glide(start: Triple, zDescend: number, t: number): Vec {
  const z = start[2] * (1 - t);
  const down = z <= zDescend ? 0 : smooth((z - zDescend) / -zDescend);
  return [start[0] * (1 - t), start[1] * (1 - down), z];
}

/** Turn-in and turn-out share of a walk, during which the walker turns to or from its path. */
const TURN = 0.15;

/** Along a two-segment path, facing the way it goes, turning from `startYaw` and to `endYaw`. */
function walk(
  points: readonly [Triple, Triple, Triple],
  startYaw: number,
  endYaw: number,
  s: number,
) {
  const [p0, p1, p2] = points;
  const l1 = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
  const l2 = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
  const d = smooth(s) * (l1 + l2);
  const onFirst = d < l1 || l2 === 0;
  const [from, to] = onFirst ? [p0, p1] : [p1, p2];
  const length = onFirst ? l1 : l2;
  const position =
    length === 0 ? ([...to] as Vec) : lerp(from, to, onFirst ? d / length : (d - l1) / length);
  const heading = length === 0 ? startYaw : Math.atan2(to[0] - from[0], to[2] - from[2]);
  let yawRad = heading;
  if (s < TURN) yawRad = lerpAngle(startYaw, heading, smooth(s / TURN));
  else if (s > 1 - TURN) yawRad = lerpAngle(heading, endYaw, smooth((s - (1 - TURN)) / TURN));
  return { position, yawRad, walking: s > 0 && s < 1 };
}

const TEAM = teamLayout();
const ZERO: Vec = [0, 0, 0];
const flying = (position: Triple): PartPose => ({
  position: [...position],
  yawRad: 0,
  walking: false,
});

/** Santa's glide: level on the snow until the whole team is past the edge. */
const SANTA_DESCEND_Z = -0.9;
/** Ježíšek's glide: he is small, so he can start down sooner. */
const JEZISEK_DESCEND_Z = -0.3;

function santaPose(layout: SantaHomeLayout, phase: HomePhase, returnYaw: number): HomePose {
  const p = phase.progress;
  const yard = layout.yard.position;
  const landing = phase.kind === 'landing';

  let carrier: { position: Vec; yawRad: number };
  let flight = 0;
  if (!landing) {
    flight = p < 0.62 ? 0 : smooth((p - 0.62) / 0.38);
    carrier = { position: p < 0.62 ? [...yard] : glide(yard, SANTA_DESCEND_Z, flight), yawRad: 0 };
  } else if (p < 0.38) {
    const u = p / 0.38;
    flight = 1 - smooth(u);
    carrier = {
      position: glide(yard, SANTA_DESCEND_Z, flight),
      yawRad: lerpAngle(returnYaw, Math.PI, smooth(u / 0.3)),
    };
  } else {
    // On the yard facing the buildings: everyone walks straight in.
    carrier = { position: [...yard], yawRad: Math.PI };
  }

  const doors = landing
    ? span(p, 0.25, 0.37) - span(p, 0.88, 1)
    : span(p, 0, 0.12) - span(p, 0.8, 1);

  // A part's walk between its parked place and its place in the lined-up team.
  const part = (parked: Pose, flight: Triple, from: number, to: number): PartPose => {
    const s = (p - from) / (to - from);
    if (s >= 1 && !landing) return flying(flight);
    if (s <= 0 && landing) return flying(flight);
    const lined = toWorld(carrier, flight);
    const exit: Triple = [parked.position[0], parked.position[1], layout.exitZ];
    const step = landing
      ? walk([lined, exit, parked.position], carrier.yawRad, parked.yawRad, clamp01(s))
      : walk([parked.position, exit, lined], parked.yawRad, 0, clamp01(s));
    return {
      position: toLocal(carrier, step.position),
      yawRad: wrap(step.yawRad - carrier.yawRad),
      walking: step.walking,
    };
  };

  const sleigh = landing
    ? part(layout.sleighParked, TEAM.sleigh.position, 0.45, 0.7)
    : part(layout.sleighParked, TEAM.sleigh.position, 0.3, 0.55);
  const reindeer = TEAM.reindeer.map((deer, i) => {
    const from = (landing ? 0.5 : 0.12) + 0.03 * i;
    return part(layout.stalls[i] as Pose, deer.position, from, from + 0.14);
  });
  return {
    teamAtHome: true,
    carrier,
    doors: clamp01(doors),
    sleigh,
    reindeer,
    angels: [[...ZERO], [...ZERO]],
    wingsFolded: 0,
    flight,
  };
}

function jezisekPose(layout: JezisekHomeLayout, phase: HomePhase, returnYaw: number): HomePose {
  const p = phase.progress;
  const rest = layout.figureRest.position;
  const door = layout.doorway.position;
  // The angels' resting places, as offsets from their flight places beside him at rest.
  const restDelta = ([0, 1] as const).map((i): Vec => {
    const local = toLocal(layout.figureRest, layout.angelRest[i]);
    const flight = ANGEL_FLIGHT[i];
    return [local[0] - flight[0], local[1] - flight[1], local[2] - flight[2]];
  });
  const angelsAt = (k: number): [Vec, Vec] => [
    lerp(ZERO, restDelta[0] as Vec, k),
    lerp(ZERO, restDelta[1] as Vec, k),
  ];

  if (phase.kind === 'landing') {
    let carrier: { position: Vec; yawRad: number };
    const flight = p < 0.35 ? 1 - smooth(p / 0.35) : 0;
    if (p < 0.35) {
      const u = p / 0.35;
      carrier = {
        position: glide(door, JEZISEK_DESCEND_Z, flight),
        yawRad: lerpAngle(returnYaw, Math.PI, smooth(u / 0.3)),
      };
    } else if (p < 0.55) {
      carrier = { position: lerp(door, rest, span(p, 0.35, 0.55)), yawRad: Math.PI };
    } else {
      carrier = { position: [...rest], yawRad: lerpAngle(Math.PI, 0, span(p, 0.55, 0.65)) };
    }
    return {
      teamAtHome: true,
      carrier,
      doors: 0,
      sleigh: null,
      reindeer: [],
      angels: angelsAt(span(p, 0.65, 0.95)),
      wingsFolded: span(p, 0.8, 1),
      flight,
    };
  }

  let position: Vec;
  const flight = p < 0.65 ? 0 : smooth((p - 0.65) / 0.35);
  if (p < 0.5) position = [...rest];
  else if (p < 0.65) position = lerp(rest, door, span(p, 0.5, 0.65));
  else position = glide(door, JEZISEK_DESCEND_Z, flight);
  return {
    teamAtHome: true,
    carrier: { position, yawRad: 0 },
    doors: 0,
    sleigh: null,
    reindeer: [],
    angels: angelsAt(1 - span(p, 0.1, 0.5)),
    wingsFolded: 1 - span(p, 0.1, 0.3),
    flight,
  };
}

function awayPose(layout: HomeLayout): HomePose {
  return {
    teamAtHome: false,
    carrier: { position: [...ZERO], yawRad: 0 },
    doors: 0,
    sleigh: layout.kind === 'santa' ? flying(TEAM.sleigh.position) : null,
    reindeer: layout.kind === 'santa' ? TEAM.reindeer.map((deer) => flying(deer.position)) : [],
    angels: [[...ZERO], [...ZERO]],
    wingsFolded: 0,
    flight: 1,
  };
}

/**
 * The pose at a home phase. `returnYawRad` is the team's facing on arrival home, relative to the
 * home frame (`headingToYawRad(returnHeading - departureHeading)`); it only matters while landing.
 */
export function choreography(layout: HomeLayout, phase: HomePhase, returnYawRad: number): HomePose {
  if (phase.kind === 'away') return awayPose(layout);
  // Parked is the very start of the roll-out.
  const at = phase.kind === 'parked' ? { kind: 'leaving' as const, progress: 0 } : phase;
  return layout.kind === 'santa'
    ? santaPose(layout, at, returnYawRad)
    : jezisekPose(layout, at, returnYawRad);
}
