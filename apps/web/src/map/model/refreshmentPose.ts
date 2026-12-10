// Where things are during a refreshment (specs/016 research R6, data-model.md "Helper pose"): the
// pit stop's descent to the stand and the air-drop helper's flight round the sleigh. Pure and free
// of three.js, so it is unit-tested without WebGL; the layer turns these numbers into transforms.
//
// Offsets are in team space (layout.ts: +Z forward, +Y up, +X left, the team one unit long and
// centred on the gift-bringer's position).
import type { CurrentRefreshment } from '@santa/core';
import { sleighAnchors } from './anchors.ts';
import type { Triple } from './layout.ts';
import { teamLayout } from './layout.ts';

export interface HelperPose {
  /** The helper's position in team space. */
  offset: Triple;
  /** 0 = basket up at the helper, 1 = basket down at the sleigh. */
  basketDrop: number;
  /** False once the helper has flown off (the end of 'fly-away'). */
  visible: boolean;
  /** Roll about the helper's forward axis, radians (+ = left wing down). */
  bankRad: number;
}

const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: Triple, b: Triple, t: number): Triple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// The driver's hands: the basket comes down to them, so the helper hovers straight above.
export const DRIVER_HANDS: Triple = sleighAnchors(teamLayout()).hands.left;
const HANDS = DRIVER_HANDS;

/** Where the helper waits while the basket is down: right above the driver. */
export const HELPER_HOVER: Triple = Object.freeze<Triple>([0, 0.9, HANDS[2]]);

/** Rope length (team units) at basketDrop 1: the basket stops just above the driver's hands. */
export const DROP_LENGTH = HELPER_HOVER[1] - (HANDS[1] + 0.05);

// Behind (-Z) and above, a little to the left, so it is seen coming in over the sleigh.
const ARRIVE_FROM: Triple = [0.35, HELPER_HOVER[1] + 1.5, HELPER_HOVER[2] - 2.5];
// Forwards, higher and to the other side: it leaves ahead of the team.
const LEAVE_TO: Triple = [-0.5, HELPER_HOVER[1] + 1.3, HELPER_HOVER[2] + 3.2];

const BANK_IN = 0.3;
const BANK_OUT = -0.25;

/** 1 = flight height, 0 = landed at the stand. Flight height outside pit stops. */
export function pitStopLift(current: CurrentRefreshment | null): number {
  if (!current || current.kind !== 'pit-stop') return 1;
  switch (current.phase) {
    case 'landing':
      return 1 - smoothstep(current.phaseProgress);
    case 'take-off':
      return smoothstep(current.phaseProgress);
    default:
      return 0;
  }
}

export function isDrinking(current: CurrentRefreshment | null): boolean {
  return current?.phase === 'drinking';
}

/** The air-drop helper's pose; null outside air drops. Continuous across phase boundaries. */
export function helperPose(current: CurrentRefreshment | null): HelperPose | null {
  if (!current || current.kind !== 'air-drop') return null;
  const p = clamp01(current.phaseProgress);
  const hover = (basketDrop: number): HelperPose => ({
    offset: HELPER_HOVER,
    basketDrop,
    visible: true,
    bankRad: 0,
  });
  switch (current.phase) {
    case 'fly-in':
      // Eased in and out: it glides down and settles into the hover without a jolt.
      return {
        offset: mix(ARRIVE_FROM, HELPER_HOVER, smoothstep(p)),
        basketDrop: 0,
        visible: true,
        bankRad: BANK_IN * Math.sin(Math.PI * p),
      };
    case 'lower':
      return hover(smoothstep(p));
    case 'drinking':
      return hover(1);
    case 'raise':
      return hover(1 - smoothstep(p));
    case 'fly-away':
      // Eased in only: it pulls away from the hover gently and is fast when it vanishes.
      return {
        offset: mix(HELPER_HOVER, LEAVE_TO, p * p),
        basketDrop: 0,
        visible: p < 1,
        bankRad: BANK_OUT * Math.sin(Math.PI * p),
      };
    default:
      // Pit-stop phases never reach here (kind is 'air-drop'); hover is a safe fallback.
      return hover(0);
  }
}
