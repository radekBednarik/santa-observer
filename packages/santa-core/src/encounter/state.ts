// The encounter at an instant (specs/024 data-model.md "EncounterState"): pure, like the rest.
import type { Route } from '../route/schema.ts';
import { encounterPhaseAt, type EncounterKind, type EncounterPhase } from './phases.ts';
import { encounterTimes } from './times.ts';

export interface CurrentEncounter {
  /** Index into `route.encounters`. */
  index: number;
  kind: EncounterKind;
  phase: EncounterPhase;
  /** Progress within the phase, 0..1. */
  phaseProgress: number;
  startUtc: number;
  endUtc: number;
}

export interface EncounterState {
  current: CurrentEncounter | null;
  /** The first encounter that has not started yet. */
  nextIndex: number | null;
  nextStartUtc: number | null;
  /** Encounters started so far, the current one included (FR-011). */
  count: number;
}

export const NO_ENCOUNTER: EncounterState = Object.freeze({
  current: null,
  nextIndex: null,
  nextStartUtc: null,
  count: 0,
});

export function encounterState(route: Route, year: number, nowUtc: number): EncounterState {
  const times = encounterTimes(route, year);
  if (times.length === 0) return NO_ENCOUNTER;
  let current: CurrentEncounter | null = null;
  let next: (typeof times)[number] | null = null;
  let count = 0;
  for (const t of times) {
    if (t.startUtc <= nowUtc) count++;
    if (t.startUtc <= nowUtc && nowUtc < t.endUtc) {
      current = {
        index: t.index,
        kind: t.kind,
        ...encounterPhaseAt((nowUtc - t.startUtc) / 1000),
        startUtc: t.startUtc,
        endUtc: t.endUtc,
      };
    } else if (next === null && t.startUtc > nowUtc) {
      next = t;
    }
  }
  return {
    current,
    nextIndex: next?.index ?? null,
    nextStartUtc: next?.startUtc ?? null,
    count,
  };
}
