// The refreshment at an instant (specs/016 data-model.md "RefreshmentState"): pure, like the rest.
import type { RefreshmentKind, Route } from '../route/schema.ts';
import { phaseAt, type RefreshmentPhase } from './phases.ts';
import { refreshmentTimes } from './times.ts';

export interface CurrentRefreshment {
  /** Index into `route.refreshments`. */
  index: number;
  kind: RefreshmentKind;
  phase: RefreshmentPhase;
  /** Progress within the phase, 0..1. */
  phaseProgress: number;
  startUtc: number;
  endUtc: number;
}

export interface RefreshmentState {
  current: CurrentRefreshment | null;
  /** The first refreshment that has not started yet. */
  nextIndex: number | null;
  nextStartUtc: number | null;
  /** Refreshments whose drinking has ended (FR-019). */
  mugs: number;
}

export const NO_REFRESHMENT: RefreshmentState = Object.freeze({
  current: null,
  nextIndex: null,
  nextStartUtc: null,
  mugs: 0,
});

export function refreshmentState(route: Route, year: number, nowUtc: number): RefreshmentState {
  const times = refreshmentTimes(route, year);
  if (times.length === 0) return NO_REFRESHMENT;
  let current: CurrentRefreshment | null = null;
  let next: (typeof times)[number] | null = null;
  let mugs = 0;
  // At most a dozen entries: a scan is cheaper than a binary search's bookkeeping.
  for (const t of times) {
    if (t.drinkEndUtc <= nowUtc) mugs++;
    if (t.startUtc <= nowUtc && nowUtc < t.endUtc) {
      current = {
        index: t.index,
        kind: t.kind,
        ...phaseAt(t.kind, (nowUtc - t.startUtc) / 1000),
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
    mugs,
  };
}
