import type { CurrentRefreshment, RefreshmentPhase } from '@santa/core';
import { describe, expect, it } from 'vitest';
import { sleighAnchors } from './anchors.ts';
import { teamLayout } from './layout.ts';
import {
  DROP_LENGTH,
  HELPER_HOVER,
  helperPose,
  isDrinking,
  pitStopLift,
  type HelperPose,
} from './refreshmentPose.ts';

const at = (
  kind: CurrentRefreshment['kind'],
  phase: RefreshmentPhase,
  phaseProgress: number,
): CurrentRefreshment => ({ index: 0, kind, phase, phaseProgress, startUtc: 0, endUtc: 1 });
const pit = (phase: RefreshmentPhase, p: number) => at('pit-stop', phase, p);
const air = (phase: RefreshmentPhase, p: number) => at('air-drop', phase, p);

const pose = (phase: RefreshmentPhase, p: number): HelperPose => {
  const found = helperPose(air(phase, p));
  if (!found) throw new Error('expected a helper pose');
  return found;
};
const distance = (a: HelperPose, b: HelperPose) =>
  Math.hypot(a.offset[0] - b.offset[0], a.offset[1] - b.offset[1], a.offset[2] - b.offset[2]);

describe('pitStopLift (specs/016 research R6)', () => {
  it('is flight height with no refreshment and during air drops', () => {
    expect(pitStopLift(null)).toBe(1);
    for (const phase of ['fly-in', 'lower', 'drinking', 'raise', 'fly-away'] as const)
      expect(pitStopLift(air(phase, 0.5))).toBe(1);
  });

  it('eases down during landing, stays down while drinking and eases up on take-off', () => {
    expect(pitStopLift(pit('landing', 0))).toBeCloseTo(1, 12);
    expect(pitStopLift(pit('landing', 0.5))).toBeCloseTo(0.5, 12);
    expect(pitStopLift(pit('landing', 1))).toBeCloseTo(0, 12);
    expect(pitStopLift(pit('drinking', 0))).toBe(0);
    expect(pitStopLift(pit('drinking', 0.7))).toBe(0);
    expect(pitStopLift(pit('take-off', 0))).toBeCloseTo(0, 12);
    expect(pitStopLift(pit('take-off', 1))).toBeCloseTo(1, 12);
  });

  it('starts and ends each move gently (smoothstep)', () => {
    expect(1 - pitStopLift(pit('landing', 0.05))).toBeLessThan(0.05 / 2);
    expect(pitStopLift(pit('take-off', 0.05))).toBeLessThan(0.05 / 2);
  });

  it('only descends during landing', () => {
    let last = Infinity;
    for (let i = 0; i <= 20; i++) {
      const lift = pitStopLift(pit('landing', i / 20));
      expect(lift).toBeLessThanOrEqual(last);
      last = lift;
    }
  });
});

describe('isDrinking', () => {
  it('is true in the drinking phase of either kind only', () => {
    expect(isDrinking(null)).toBe(false);
    expect(isDrinking(pit('drinking', 0.3))).toBe(true);
    expect(isDrinking(air('drinking', 0.3))).toBe(true);
    expect(isDrinking(pit('landing', 0.9))).toBe(false);
    expect(isDrinking(air('lower', 0.9))).toBe(false);
  });
});

describe('helperPose (specs/016 data-model.md "Helper pose")', () => {
  const layout = teamLayout();
  const hands = sleighAnchors(layout).hands.left;

  it('is null with no refreshment and during pit stops', () => {
    expect(helperPose(null)).toBeNull();
    expect(helperPose(pit('drinking', 0.5))).toBeNull();
  });

  it('hovers above the sleigh, over the driver, from lowering to raising', () => {
    for (const phase of ['lower', 'drinking', 'raise'] as const) {
      const p = pose(phase, 0.5);
      expect(p.offset).toEqual(HELPER_HOVER);
    }
    const [x, y, z] = HELPER_HOVER;
    expect(x).toBe(0);
    expect(y).toBeGreaterThan(0.7);
    expect(y).toBeLessThan(1.1);
    // Over the sleigh, which sits at the back of the team.
    const sleighZ = layout.sleigh.position[2];
    expect(Math.abs(z - sleighZ)).toBeLessThan(layout.sleigh.scale / 2);
    expect(Math.abs(z - hands[2])).toBeLessThan(0.05);
  });

  it('lets the basket down to just above the driver hands', () => {
    const basketY = HELPER_HOVER[1] - DROP_LENGTH;
    expect(basketY).toBeGreaterThan(hands[1]);
    expect(basketY - hands[1]).toBeLessThan(0.1);
  });

  it('comes in from behind and above', () => {
    const start = pose('fly-in', 0);
    expect(start.offset[2]).toBeLessThan(HELPER_HOVER[2] - 2);
    expect(start.offset[1]).toBeGreaterThan(HELPER_HOVER[1] + 0.4);
    expect(start.visible).toBe(true);
    expect(start.basketDrop).toBe(0);
  });

  it('lowers, holds and raises the basket', () => {
    expect(pose('fly-in', 0.9).basketDrop).toBe(0);
    expect(pose('lower', 0).basketDrop).toBeCloseTo(0, 12);
    expect(pose('lower', 0.5).basketDrop).toBeCloseTo(0.5, 12);
    expect(pose('lower', 1).basketDrop).toBeCloseTo(1, 12);
    expect(pose('drinking', 0.4).basketDrop).toBe(1);
    expect(pose('raise', 0).basketDrop).toBeCloseTo(1, 12);
    expect(pose('raise', 1).basketDrop).toBeCloseTo(0, 12);
    expect(pose('fly-away', 0.2).basketDrop).toBe(0);
  });

  it('flies away forwards and up, and is gone at the very end', () => {
    const late = pose('fly-away', 0.95);
    expect(late.offset[2]).toBeGreaterThan(HELPER_HOVER[2] + 1);
    expect(late.offset[1]).toBeGreaterThan(HELPER_HOVER[1]);
    expect(late.visible).toBe(true);
    expect(pose('fly-away', 1).visible).toBe(false);
  });

  it('is continuous across phase boundaries', () => {
    const order = ['fly-in', 'lower', 'drinking', 'raise', 'fly-away'] as const;
    for (let i = 0; i < order.length - 1; i++) {
      const end = pose(order[i] as RefreshmentPhase, 1);
      const start = pose(order[i + 1] as RefreshmentPhase, 0);
      expect(distance(end, start)).toBeLessThan(1e-9);
      expect(Math.abs(end.basketDrop - start.basketDrop)).toBeLessThan(1e-9);
      expect(Math.abs(end.bankRad - start.bankRad)).toBeLessThan(1e-9);
    }
  });

  it('moves smoothly within a phase (no jumps between small steps)', () => {
    for (const phase of ['fly-in', 'fly-away'] as const) {
      for (let i = 0; i < 100; i++) {
        const a = pose(phase, i / 100);
        const b = pose(phase, (i + 1) / 100);
        expect(distance(a, b)).toBeLessThan(0.1);
        expect(Math.abs(a.bankRad - b.bankRad)).toBeLessThan(0.05);
      }
    }
  });

  it('banks gently and is level while hovering', () => {
    expect(pose('drinking', 0.5).bankRad).toBe(0);
    for (let i = 0; i <= 10; i++) {
      expect(Math.abs(pose('fly-in', i / 10).bankRad)).toBeLessThan(0.5);
      expect(Math.abs(pose('fly-away', i / 10).bankRad)).toBeLessThan(0.5);
    }
    expect(Math.abs(pose('fly-in', 0.5).bankRad)).toBeGreaterThan(0.05);
  });
});
