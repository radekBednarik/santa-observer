import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_KINDS,
  encounterPhaseAt,
  type CurrentEncounter,
  type EncounterKind,
} from '@santa/core';
import { encounterPose, FIGURE_COUNT } from './encounterPose.ts';
import type { Triple } from './layout.ts';

const HANDS: Triple = [0.1, 0.3, -0.2];
const at = (kind: EncounterKind, seconds: number): CurrentEncounter => ({
  index: 0,
  kind,
  ...encounterPhaseAt(seconds),
  startUtc: 0,
  endUtc: 120_000,
});
const pose = (kind: EncounterKind, s: number, still = false) =>
  encounterPose(at(kind, s), { still, hands: HANDS });
const dist = (a: Triple, b: Triple) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('encounterPose', () => {
  it('is null outside encounters', () => {
    expect(encounterPose(null, { still: false, hands: HANDS })).toBeNull();
  });

  it('poses every figure of every kind', () => {
    for (const kind of ENCOUNTER_KINDS) {
      expect(pose(kind, 60)?.figures).toHaveLength(FIGURE_COUNT[kind]);
    }
  });

  it('moves continuously across the phase edges', () => {
    for (const kind of ENCOUNTER_KINDS) {
      for (const edge of [30, 90]) {
        const a = pose(kind, edge - 0.001);
        const b = pose(kind, edge + 0.001);
        a?.figures.forEach((f, i) => {
          expect(dist(f.offset, b?.figures[i]?.offset ?? [9, 9, 9])).toBeLessThan(0.02);
        });
      }
    }
  });

  it('comes from afar and goes away again', () => {
    for (const kind of ENCOUNTER_KINDS) {
      if (kind === 'parallel') continue;
      const start = pose(kind, 0)?.figures[1] ?? pose(kind, 0)?.figures[0];
      const mid = pose(kind, 60)?.figures[1] ?? pose(kind, 60)?.figures[0];
      expect(dist(start?.offset ?? [0, 0, 0], mid?.offset ?? [0, 0, 0])).toBeGreaterThan(1);
    }
  });

  it('is gone at the very end', () => {
    expect(pose('jets', 120)?.visible).toBe(false);
    expect(pose('jets', 119)?.visible).toBe(true);
  });

  it('beams the UFO light and blinks the station only during the act', () => {
    expect(pose('ufo', 10)?.effect).toBe(0);
    expect(pose('ufo', 60)?.effect).toBe(1);
    expect(pose('station', 60)?.effect).toBe(1);
    expect(pose('station', 100)?.effect).toBe(0);
  });

  it('opens the portal before the visitor appears and closes it after he leaves', () => {
    const early = pose('parallel', 10);
    expect(early?.effect).toBeGreaterThan(0.5);
    expect(early?.fade).toBeLessThan(0.3);
    expect(pose('parallel', 60)).toMatchObject({ effect: 1, fade: 1 });
    const late = pose('parallel', 115);
    expect(late?.fade).toBe(0);
    expect(late?.effect).toBeLessThan(0.5);
  });

  it('puts one balloon into the hands', () => {
    const held = pose('balloons', 100)?.figures[0]?.offset;
    expect(dist(held ?? [9, 9, 9], [HANDS[0], HANDS[1] + 0.35, HANDS[2]])).toBeLessThan(1e-9);
    expect(pose('balloons', 100)?.effect).toBe(1);
  });

  it('holds the act pose with reduced motion', () => {
    for (const kind of ENCOUNTER_KINDS) {
      expect(pose(kind, 5, true)?.figures).toEqual(pose(kind, 60, false)?.figures);
    }
  });
});
