// Where the team is relative to its home at a journey instant (specs/014 research R3,
// data-model.md "HomePhase"): a pure function of the instant, so preview, reload and a return to
// the tab show the matching point of the roll-out or landing (FR-006).

/** Length of the roll-out before departure and of the landing after the return (spec Q1). */
export const ROLL_OUT_MS = 12_000;

export type HomePhaseKind = 'parked' | 'leaving' | 'away' | 'landing';

export interface HomePhase {
  kind: HomePhaseKind;
  /** 0 → 1 through the roll-out or landing; 0 otherwise. Always below 1. */
  progress: number;
}

const PARKED: HomePhase = { kind: 'parked', progress: 0 };
const AWAY: HomePhase = { kind: 'away', progress: 0 };

export function homePhase(
  nowUtc: number,
  departureUtc: number,
  returnUtc: number,
  reducedMotion: boolean,
): HomePhase {
  if (nowUtc >= departureUtc && nowUtc < returnUtc) return AWAY;
  const leavingFrom = departureUtc - ROLL_OUT_MS;
  if (nowUtc < leavingFrom || nowUtc >= returnUtc + ROLL_OUT_MS || reducedMotion) return PARKED;
  return nowUtc < departureUtc
    ? { kind: 'leaving', progress: (nowUtc - leavingFrom) / ROLL_OUT_MS }
    : { kind: 'landing', progress: (nowUtc - returnUtc) / ROLL_OUT_MS };
}
