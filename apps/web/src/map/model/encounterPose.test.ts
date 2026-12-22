import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_KINDS,
  encounterPhaseAt,
  type CurrentEncounter,
  type EncounterKind,
} from '@santa/core';
import {
  elapsedSeconds,
  encounterPose,
  encounterPoseAt,
  FIGURE_COUNT,
  visitorScale,
} from './encounterPose.ts';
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

  it('gives the same pose by elapsed time (specs/025)', () => {
    for (const s of [0, 12, 30, 61, 90, 111, 120]) {
      expect(elapsedSeconds(at('jets', s))).toBeCloseTo(s, 9);
      expect(encounterPoseAt('jets', s, { still: false, hands: HANDS })).toMatchObject({
        figures: pose('jets', s)?.figures ?? [],
      });
    }
  });

  it('weaves the jets, leaning into each turn, clear of the team (specs/025 FR-014)', () => {
    const xs: number[] = [];
    for (let s = 40; s <= 80; s += 0.1) {
      const jet = pose('jets', s)?.figures[0];
      if (!jet) throw new Error('no jet');
      xs.push(jet.offset[0]);
      // Wings reach 0.24 from the middle; the sleigh and reindeer lie within 0.1 of the path.
      expect(jet.offset[0]).toBeGreaterThan(0.24 + 0.1 + 0.1);
      const swing = jet.offset[0] - 0.85;
      // Positive bank leans to -X, back towards the middle of a swing to +X.
      if (Math.abs(swing) > 0.03) expect(Math.sign(jet.bankRad)).toBe(Math.sign(swing));
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.15);
  });

  it('keeps the bank continuous where the escort starts and ends', () => {
    for (const edge of [30, 90]) {
      for (const i of [0, 1, 2]) {
        const before = pose('jets', edge - 0.001)?.figures[i]?.bankRad ?? 9;
        expect(pose('jets', edge + 0.001)?.figures[i]?.bankRad).toBeCloseTo(before, 2);
      }
    }
  });

  it('grows the parallel visitor out of the portal and back, both ways (specs/025 FR-011)', () => {
    expect(visitorScale('santa') * visitorScale('jezisek')).toBeCloseTo(1, 9);
    for (const watched of ['santa', 'jezisek'] as const) {
      const visit = (s: number) =>
        encounterPose(at('parallel', s), { still: false, hands: HANDS, watched })?.figures;
      const [portal] = visit(60) ?? [];
      for (const s of [1, 119]) {
        const [, visitor] = visit(s) ?? [];
        expect(dist(visitor?.offset ?? [9, 9, 9], portal?.offset ?? [0, 0, 0])).toBeLessThan(0.05);
        expect(visitor?.scale).toBeLessThan(0.05 * visitorScale(watched));
      }
      expect(visit(60)?.[1]?.scale).toBeCloseTo(visitorScale(watched), 9);
      for (let s = 0; s < 120; s += 0.05) {
        const [a, b] = [visit(s)?.[1], visit(s + 0.05)?.[1]];
        expect(dist(a?.offset ?? [9, 9, 9], b?.offset ?? [0, 0, 0])).toBeLessThan(0.05);
      }
    }
  });

  it('holds the act pose with reduced motion', () => {
    for (const kind of ENCOUNTER_KINDS) {
      expect(pose(kind, 5, true)?.figures).toEqual(pose(kind, 60, false)?.figures);
    }
  });
});
