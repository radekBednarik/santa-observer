// When the soft jingle-bell clip restarts and how loud it is in each mode (specs/008, change of
// 2026-12-06). Pure: the scheduler in bellPlayer.ts feeds it the audio clock.
import type { JourneyPhase } from '@santa/core';

/** Looping at full level in flight, quieter while parked at a stop, or nothing. */
export type BellMode = 'flying' | 'parked' | 'silent';

/**
 * The clip jingles for about 2.5 s on a 0.3 s pulse, then rings out. Restarting it every 2.4 s
 * (8 pulses) keeps the pulse going while the previous copy's tail fades under the next one, so
 * the loop has no gap and no doubled beat.
 */
export const LOOP_PERIOD_S = 2.4;

/** Share of the distance volume in each mode: softer while Santa is parked (FR-004). */
const LEVEL: Record<BellMode, number> = { flying: 1, parked: 0.4, silent: 0 };

export function bellMode(input: { play: boolean; phase: JourneyPhase | null }): BellMode {
  if (!input.play) return 'silent';
  if (input.phase === 'in-flight') return 'flying';
  if (input.phase === 'at-stop') return 'parked';
  return 'silent';
}

export function modeLevel(mode: BellMode): number {
  return LEVEL[mode];
}

/**
 * Start time of the next copy of the clip after one started at `previous` (null: none yet, start
 * at once). Never before `now`, so a pause or a jump in time resumes the loop instead of firing a
 * burst of missed copies.
 */
export function nextLoopStart(previous: number | null, now: number): number {
  return previous === null ? now : Math.max(now, previous + LOOP_PERIOD_S);
}
