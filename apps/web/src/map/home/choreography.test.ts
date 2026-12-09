import { describe, expect, it } from 'vitest';
import { teamLayout } from '../model/layout.ts';
import {
  ANGEL_FLIGHT,
  choreography,
  headingToYawRad,
  toWorld,
  type HomePose,
} from './choreography.ts';
import {
  homeLayout,
  undersideRadius,
  type JezisekHomeLayout,
  type SantaHomeLayout,
  type Triple,
} from './homeLayout.ts';
import type { HomePhase } from './homePhase.ts';

const santa = homeLayout('santa') as SantaHomeLayout;
const jezisek = homeLayout('jezisek') as JezisekHomeLayout;
const team = teamLayout();
const PARKED: HomePhase = { kind: 'parked', progress: 0 };
const AWAY: HomePhase = { kind: 'away', progress: 0 };
const leaving = (progress: number): HomePhase => ({ kind: 'leaving', progress });
const landing = (progress: number): HomePhase => ({ kind: 'landing', progress });
const END = 1 - 1e-9;

const close = (a: Triple, b: Triple, digits = 6) => {
  for (let i = 0; i < 3; i++) expect(a[i]).toBeCloseTo(b[i] as number, digits);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const closeAngle = (a: number, b: number) => {
  expect(wrap(a - b)).toBeCloseTo(0, 6);
};

/** World (home-frame) position and facing of every moving part. */
const worldParts = (pose: HomePose) =>
  [...(pose.sleigh ? [pose.sleigh] : []), ...pose.reindeer].map((part) => ({
    position: toWorld(pose.carrier, part.position),
    yawRad: pose.carrier.yawRad + part.yawRad,
  }));
const angelWorld = (pose: HomePose, i: 0 | 1) => {
  const flight = ANGEL_FLIGHT[i];
  const delta = pose.angels[i];
  return toWorld(pose.carrier, [flight[0] + delta[0], flight[1] + delta[1], flight[2] + delta[2]]);
};

const expectFlightPose = (pose: HomePose) => {
  close(pose.carrier.position, [0, 0, 0]);
  closeAngle(pose.carrier.yawRad, 0);
  close(pose.sleigh?.position ?? [9, 9, 9], team.sleigh.position);
  pose.reindeer.forEach((deer, i) => {
    close(deer.position, team.reindeer[i]?.position ?? [9, 9, 9]);
    closeAngle(deer.yawRad, 0);
    expect(deer.walking).toBe(false);
  });
};

describe('choreography: Santa (specs/014 data-model "Choreography")', () => {
  const RETURN_YAW = 2.2;

  it('parks the sleigh in the garage and every reindeer in its stall', () => {
    const pose = choreography(santa, PARKED, 0);
    expect(pose.teamAtHome).toBe(true);
    expect(pose.doors).toBe(0);
    const [sleigh, ...deer] = worldParts(pose);
    close(sleigh?.position ?? [9, 9, 9], santa.sleighParked.position);
    deer.forEach((d, i) => {
      close(d.position, santa.stalls[i]?.position ?? [9, 9, 9]);
      closeAngle(d.yawRad, 0);
    });
  });

  it('starts the roll-out from the parked pose', () => {
    expect(worldParts(choreography(santa, leaving(0), 0))).toEqual(
      worldParts(choreography(santa, PARKED, 0)),
    );
  });

  it('ends the roll-out exactly in the flight pose (FR-004, SC-002)', () => {
    const pose = choreography(santa, leaving(END), 0);
    expectFlightPose(pose);
    expect(pose.doors).toBeCloseTo(0, 6);
  });

  it('draws the team in flight, not at home, while away', () => {
    const pose = choreography(santa, AWAY, 0);
    expect(pose.teamAtHome).toBe(false);
    expect(pose.doors).toBe(0);
    expectFlightPose(pose);
  });

  it('opens the doors while the team comes out', () => {
    expect(choreography(santa, leaving(0.3), 0).doors).toBe(1);
    expect(choreography(santa, leaving(0.05), 0).doors).toBeGreaterThan(0);
    expect(choreography(santa, leaving(0.05), 0).doors).toBeLessThan(1);
  });

  it('walks the reindeer only while they move', () => {
    expect(choreography(santa, leaving(0.05), 0).reindeer.some((d) => d.walking)).toBe(false);
    expect(choreography(santa, leaving(0.3), 0).reindeer.some((d) => d.walking)).toBe(true);
    expect(choreography(santa, leaving(0.7), 0).reindeer.some((d) => d.walking)).toBe(false);
    expect(choreography(santa, landing(0.7), RETURN_YAW).reindeer.some((d) => d.walking)).toBe(
      true,
    );
  });

  it('lines the team up on the yard before lifting off', () => {
    const pose = choreography(santa, leaving(0.6), 0);
    close(pose.carrier.position, santa.yard.position);
    close(pose.sleigh?.position ?? [9, 9, 9], team.sleigh.position);
  });

  it('comes closer to the flight pose all through the glide', () => {
    let last = Infinity;
    for (let p = 0.6; p < 1; p += 0.005) {
      const [x, y, z] = choreography(santa, leaving(p), 0).carrier.position;
      const distance = Math.hypot(x, y, z);
      expect(distance).toBeLessThanOrEqual(last + 1e-12);
      expect(y).toBeGreaterThanOrEqual(0);
      last = distance;
    }
  });

  it('starts the landing exactly in the flight pose, facing the return heading', () => {
    const pose = choreography(santa, landing(0), RETURN_YAW);
    close(pose.carrier.position, [0, 0, 0]);
    closeAngle(pose.carrier.yawRad, RETURN_YAW);
    close(pose.sleigh?.position ?? [9, 9, 9], team.sleigh.position);
  });

  it('ends the landing in the parked pose with the doors closed', () => {
    const end = choreography(santa, landing(END), RETURN_YAW);
    const parked = worldParts(choreography(santa, PARKED, 0));
    worldParts(end).forEach((part, i) => {
      close(part.position, parked[i]?.position ?? [9, 9, 9], 5);
      closeAngle(part.yawRad, parked[i]?.yawRad ?? 9);
    });
    expect(end.doors).toBeCloseTo(0, 6);
  });

  it.each([
    ['leaving', 0],
    ['landing', 0],
    ['landing', RETURN_YAW],
    ['landing', -3],
  ] as const)('never passes through the island (%s, return yaw %d)', (kind, yaw) => {
    const { island } = santa;
    for (let p = 0; p < 1; p += 0.004) {
      const pose = choreography(santa, { kind, progress: p }, yaw);
      for (const part of worldParts(pose)) {
        const [x, y, z] = part.position;
        if (y >= island.top - 1e-9) continue;
        const reach = Math.hypot(x - island.centre[0], z - island.centre[2]);
        expect(reach).toBeGreaterThan(undersideRadius(island, y));
      }
    }
  });
});

describe('choreography: flight blend (specs/014: home and flight sizes)', () => {
  it.each([
    ['santa', santa],
    ['jezisek', jezisek],
  ] as const)('%s: 0 at home, 1 in flight, rising through the glide', (_, layout) => {
    expect(choreography(layout, PARKED, 0).flight).toBe(0);
    expect(choreography(layout, AWAY, 0).flight).toBe(1);
    expect(choreography(layout, leaving(0.6), 0).flight).toBe(0);
    expect(choreography(layout, leaving(END), 0).flight).toBeCloseTo(1, 6);
    expect(choreography(layout, landing(0), 0.5).flight).toBe(1);
    expect(choreography(layout, landing(END), 0.5).flight).toBe(0);
    let last = 0;
    for (let p = 0; p < 1; p += 0.01) {
      const blend = choreography(layout, leaving(p), 0).flight;
      expect(blend).toBeGreaterThanOrEqual(last);
      last = blend;
    }
  });
});

describe('choreography: Ježíšek', () => {
  it('rests him in the stable with the angels on the roof and in the yard, wings folded', () => {
    const pose = choreography(jezisek, PARKED, 0);
    close(pose.carrier.position, jezisek.figureRest.position);
    close(angelWorld(pose, 0), jezisek.angelRest[0]);
    close(angelWorld(pose, 1), jezisek.angelRest[1]);
    expect(pose.wingsFolded).toBe(1);
    expect(pose.reindeer).toHaveLength(0);
    expect(pose.sleigh).toBeNull();
  });

  it('ends the roll-out in the flight pose with the angels beside him, wings open', () => {
    const pose = choreography(jezisek, leaving(END), 0);
    close(pose.carrier.position, [0, 0, 0]);
    closeAngle(pose.carrier.yawRad, 0);
    for (const delta of pose.angels) close(delta, [0, 0, 0]);
    expect(pose.wingsFolded).toBeCloseTo(0, 6);
  });

  it('steps out through the doorway before gliding off', () => {
    close(choreography(jezisek, leaving(0.65), 0).carrier.position, jezisek.doorway.position);
  });

  it('lands back in the parked pose', () => {
    const end = choreography(jezisek, landing(END), 1.5);
    const parked = choreography(jezisek, PARKED, 0);
    close(end.carrier.position, parked.carrier.position);
    closeAngle(end.carrier.yawRad, 0);
    close(angelWorld(end, 0), jezisek.angelRest[0], 5);
    close(angelWorld(end, 1), jezisek.angelRest[1], 5);
    expect(end.wingsFolded).toBeCloseTo(1, 6);
    close(choreography(jezisek, landing(0), 1.5).carrier.position, [0, 0, 0]);
  });

  it('never passes through his cloud island', () => {
    const { island } = jezisek;
    for (const kind of ['leaving', 'landing'] as const) {
      for (let p = 0; p < 1; p += 0.004) {
        const pose = choreography(jezisek, { kind, progress: p }, 1);
        for (const z of [-0.12, 0.12]) {
          const [x, y, wz] = toWorld(pose.carrier, [0, 0, z]);
          if (y >= island.top - 1e-9) continue;
          const reach = Math.hypot(x - island.centre[0], wz - island.centre[2]);
          expect(reach).toBeGreaterThan(undersideRadius(island, y));
        }
      }
    }
  });
});

describe('headingToYawRad', () => {
  it('turns a clockwise heading change into a yaw about +Y (+X is the left)', () => {
    expect(headingToYawRad(90)).toBeCloseTo(-Math.PI / 2, 12);
    expect(headingToYawRad(-45)).toBeCloseTo(Math.PI / 4, 12);
  });
});

describe('toWorld', () => {
  it('rotates about +Y then moves to the carrier', () => {
    close(toWorld({ position: [1, 2, 3], yawRad: Math.PI / 2 }, [0, 0, 1]), [2, 2, 3]);
  });
});
