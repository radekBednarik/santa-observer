// Phases of a refreshment (specs/016 clarification 2026-12-10): fixed lengths per kind.
import type { RefreshmentKind } from '../route/schema.ts';

export type RefreshmentPhase =
  'landing' | 'drinking' | 'take-off' | 'fly-in' | 'lower' | 'raise' | 'fly-away';

export interface PhaseSpan {
  readonly phase: RefreshmentPhase;
  readonly seconds: number;
}

export const PIT_STOP_PHASES: readonly PhaseSpan[] = Object.freeze([
  Object.freeze({ phase: 'landing', seconds: 20 }),
  Object.freeze({ phase: 'drinking', seconds: 140 }),
  Object.freeze({ phase: 'take-off', seconds: 20 }),
] as const);

export const AIR_DROP_PHASES: readonly PhaseSpan[] = Object.freeze([
  Object.freeze({ phase: 'fly-in', seconds: 25 }),
  Object.freeze({ phase: 'lower', seconds: 15 }),
  Object.freeze({ phase: 'drinking', seconds: 40 }),
  Object.freeze({ phase: 'raise', seconds: 15 }),
  Object.freeze({ phase: 'fly-away', seconds: 25 }),
] as const);

export const phasesOf = (kind: RefreshmentKind): readonly PhaseSpan[] =>
  kind === 'pit-stop' ? PIT_STOP_PHASES : AIR_DROP_PHASES;

/** Total length of a refreshment of this kind, seconds (180 pit stop, 120 air drop). */
export function durationOf(kind: RefreshmentKind): number {
  return phasesOf(kind).reduce((sum, p) => sum + p.seconds, 0);
}

/** Seconds from the start of a refreshment to the start and end of its drinking phase. */
export function drinkWindow(kind: RefreshmentKind): { start: number; end: number } {
  let start = 0;
  for (const p of phasesOf(kind)) {
    if (p.phase === 'drinking') return { start, end: start + p.seconds };
    start += p.seconds;
  }
  throw new Error(`no drinking phase for ${kind}`);
}

/** Phase and progress within it (0..1) after `elapsedS` seconds; clamped to the first/last phase. */
export function phaseAt(
  kind: RefreshmentKind,
  elapsedS: number,
): { phase: RefreshmentPhase; phaseProgress: number } {
  const phases = phasesOf(kind);
  let start = 0;
  for (const p of phases) {
    if (elapsedS < start + p.seconds) {
      return { phase: p.phase, phaseProgress: Math.max(0, (elapsedS - start) / p.seconds) };
    }
    start += p.seconds;
  }
  const last = phases[phases.length - 1] as PhaseSpan;
  return { phase: last.phase, phaseProgress: 1 };
}
