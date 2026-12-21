// Funny encounters on the way (specs/024): the kinds and the fixed phases of each one.

/** Every kind of encounter; each appears at least once a night (FR-002). */
export const ENCOUNTER_KINDS = [
  'jets',
  'ufo',
  'parallel',
  'stork',
  'station',
  'geese',
  'balloons',
] as const;

export type EncounterKind = (typeof ENCOUNTER_KINDS)[number];

export type EncounterPhase = 'arrive' | 'act' | 'leave';

export interface EncounterPhaseSpan {
  readonly phase: EncounterPhase;
  readonly seconds: number;
}

/** specs/024 clarification: arrive 30 s, act 60 s, leave 30 s. */
export const ENCOUNTER_PHASES: readonly EncounterPhaseSpan[] = Object.freeze([
  Object.freeze({ phase: 'arrive', seconds: 30 }),
  Object.freeze({ phase: 'act', seconds: 60 }),
  Object.freeze({ phase: 'leave', seconds: 30 }),
] as const);

/** Length of every encounter, seconds. */
export const ENCOUNTER_SECONDS = ENCOUNTER_PHASES.reduce((sum, p) => sum + p.seconds, 0);

/** Seconds from an encounter's start to the start of its act. */
export const ACT_START_SECONDS = 30;

/** Phase and progress within it (0..1) after `elapsedS` seconds; clamped at both ends. */
export function encounterPhaseAt(elapsedS: number): {
  phase: EncounterPhase;
  phaseProgress: number;
} {
  let start = 0;
  for (const p of ENCOUNTER_PHASES) {
    if (elapsedS < start + p.seconds) {
      return { phase: p.phase, phaseProgress: Math.max(0, (elapsedS - start) / p.seconds) };
    }
    start += p.seconds;
  }
  return { phase: 'leave', phaseProgress: 1 };
}
