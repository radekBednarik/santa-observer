// When Ježíšek's little bell rings (specs/012 FR-016, research R6). Czech tradition: the bell
// rings when Ježíšek has come. In flight a soft single ring now and then; on arriving at a stop
// three clear strikes; quiet while he stays. Pure apart from its own small state: the player
// feeds it the audio clock and gets back strike times to schedule.
import type { BellMode } from './rhythm.ts';

export const FLYING_LEVEL = 0.5;
const FLYING_MIN_S = 4;
const FLYING_SPREAD_S = 3;
export const ARRIVAL_STRIKES = 3;
export const STRIKE_SPACING_S = 0.4;
/** A new arrival ring starts no sooner than this after the previous one began. */
export const ARRIVAL_GAP_S = 8;

export interface Strike {
  /** Audio-clock time, never before the `now` it was scheduled at. */
  at: number;
  /** Share of the distance volume. */
  level: number;
}

export interface LittleBell {
  /** Strikes due from `now` on, given the mode and whether he has just arrived at a stop. */
  update(now: number, mode: BellMode, arrived: boolean): Strike[];
}

export function createLittleBell(rng: () => number): LittleBell {
  let nextFlyingRing: number | null = null;
  let lastArrivalRing: number | null = null;
  const nextGap = () => FLYING_MIN_S + FLYING_SPREAD_S * rng();

  return {
    update(now, mode, arrived) {
      if (mode === 'silent') {
        nextFlyingRing = null;
        lastArrivalRing = null;
        return [];
      }
      if (arrived && (lastArrivalRing === null || now - lastArrivalRing >= ARRIVAL_GAP_S)) {
        lastArrivalRing = now;
        const strikes = Array.from({ length: ARRIVAL_STRIKES }, (_, i) => ({
          at: Math.round((now + i * STRIKE_SPACING_S) * 1e6) / 1e6,
          level: 1,
        }));
        const last = strikes.at(-1)?.at ?? now;
        nextFlyingRing = last + nextGap();
        return strikes;
      }
      if (mode !== 'flying') return [];
      if (nextFlyingRing !== null && now < nextFlyingRing) return [];
      // Due (or the first ring of a flight): ring now, never a backlog of missed rings.
      nextFlyingRing = now + nextGap();
      return [{ at: now, level: FLYING_LEVEL }];
    },
  };
}
