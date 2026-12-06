// Display-only easing of Santa's facing direction and lean (specs/006 FR-010, research R9). The
// simulation stays a pure function of time, so a time jump (preview controls, a woken tab) would
// flip the drawn direction in one frame; this rate-limits what is drawn instead. Normal turning
// is far slower than the limits, so the drawn values equal the computed ones during playback.
import type { JourneyState } from '@santa/core';
import { bearingDiff } from './camera.ts';

/** A 180° jump settles in 0.25 s. */
export const HEADING_EASE_DEG_PER_S = 720;
/** A full lean (15°) builds up or fades in 0.25 s. */
export const BANK_EASE_DEG_PER_S = 60;

export interface TurnPresenter {
  /** The state to draw at monotonic time `frameMs`: heading and bank eased, the rest as given. */
  present(state: JourneyState, frameMs: number): JourneyState;
  /** Forget the last drawn values: the next frame shows the computed ones. */
  reset(): void;
}

const norm360 = (deg: number) => {
  const n = ((deg % 360) + 360) % 360;
  return n === 360 ? 0 : n;
};

/** Step `current` towards `target` by at most `maxStep`, without overshooting. */
const approach = (current: number, target: number, maxStep: number) =>
  Math.abs(target - current) <= maxStep ? target : current + Math.sign(target - current) * maxStep;

export function createTurnPresenter(): TurnPresenter {
  let last: { headingDeg: number; bankDeg: number; frameMs: number } | null = null;

  return {
    present(state, frameMs) {
      // Never let a bad value stick: show it as is and keep the last good one.
      if (!Number.isFinite(state.headingDeg) || !Number.isFinite(state.bankDeg)) return state;
      if (!last) {
        last = { headingDeg: state.headingDeg, bankDeg: state.bankDeg, frameMs };
        return state;
      }
      const dtS = Math.max(0, frameMs - last.frameMs) / 1000;
      const headingStep = HEADING_EASE_DEG_PER_S * dtS;
      const remaining = bearingDiff(last.headingDeg, state.headingDeg);
      const headingDeg =
        Math.abs(remaining) <= headingStep
          ? state.headingDeg
          : norm360(last.headingDeg + Math.sign(remaining) * headingStep);
      const bankDeg = approach(last.bankDeg, state.bankDeg, BANK_EASE_DEG_PER_S * dtS);
      last = { headingDeg, bankDeg, frameMs: Math.max(frameMs, last.frameMs) };
      return headingDeg === state.headingDeg && bankDeg === state.bankDeg
        ? state
        : { ...state, headingDeg, bankDeg };
    },
    reset() {
      last = null;
    },
  };
}
