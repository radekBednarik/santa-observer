/**
 * Refreshment planner (specs/016 research R5): picks about one refreshment per 2 hours of the
 * journey, a pit stop where the path is over land on a leg long enough to land, an air drop where
 * it is over water for the whole drop. Pure and deterministic; the CLI in refreshments.ts adds
 * the country and writes route.json.
 */
import {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  durationOf,
  type LandSpan,
  type Refreshment,
  type RefreshmentKind,
  type Route,
} from '@santa/core';

export const TARGET_SPACING_S = 2 * 3600;
export const MIN_SPACING_S = 3600;
/** A pit stop needs this much flight on its leg (FR-003: flight left ≥ half the leg). */
export const MIN_PIT_LEG_S = 2 * durationOf('pit-stop');
/** A land span must cover this share of the leg to hold a stand. */
export const MIN_PIT_SPAN = 0.02;
/** Water around an air drop, as a share of its own length. */
export const AIR_DROP_MARGIN = 0.1;

export interface Candidate {
  kind: RefreshmentKind;
  leg: number;
  at: number;
  /** Seconds after departure. */
  startS: number;
}

const YEAR = 2026;

function longestSpan(spans: readonly LandSpan[]): LandSpan | null {
  let best: LandSpan | null = null;
  for (const span of spans) if (!best || span[1] - span[0] > best[1] - best[0]) best = span;
  return best;
}

/** The longest stretch of water on a leg, as fractions. */
function longestWater(spans: readonly LandSpan[]): [number, number] {
  let best: [number, number] = [0, 0];
  let from = 0;
  for (const [start, end] of [...spans, [1, 1] as LandSpan]) {
    if (start - from > best[1] - best[0]) best = [from, start];
    from = Math.max(from, end);
  }
  return best;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Every possible refreshment: at most one pit stop and one air drop per leg between stops. */
export function candidates(route: Route): Candidate[] {
  const departure = departureUtc(route, YEAR);
  const list: Candidate[] = [];
  for (let leg = 1; leg < route.stops.length; leg++) {
    const legStart = departFromStopUtc(route, YEAR, leg - 1);
    const flightS = (arrivalUtc(route, YEAR, leg) - legStart) / 1000;
    const offsetS = (legStart - departure) / 1000;
    const spans = route.landSpans[leg] ?? [];
    const land = longestSpan(spans);
    if (flightS >= MIN_PIT_LEG_S && land && land[1] - land[0] >= MIN_PIT_SPAN) {
      const at = round6((land[0] + land[1]) / 2);
      list.push({
        kind: 'pit-stop',
        leg,
        at,
        startS: offsetS + at * (flightS - durationOf('pit-stop')),
      });
    }
    const drop = durationOf('air-drop') / flightS;
    const [from, to] = longestWater(spans);
    if (to - from >= drop * (1 + 2 * AIR_DROP_MARGIN) && from + drop < 1) {
      const at = round6(from + (to - from - drop) / 2);
      list.push({ kind: 'air-drop', leg, at, startS: offsetS + at * flightS });
    }
  }
  return list;
}

/**
 * One refreshment per target time (every 2 h after departure, before the last leg): the candidate
 * starting closest to it, on a later leg and at least an hour after the previous pick. Ties go to
 * the kind picked less so far.
 */
export function planRefreshments(route: Route): Candidate[] {
  const all = candidates(route);
  const departure = departureUtc(route, YEAR);
  const lastLegStartS = (departFromStopUtc(route, YEAR, route.stops.length - 2) - departure) / 1000;
  const picks: Candidate[] = [];
  const count = { 'pit-stop': 0, 'air-drop': 0 };
  for (let target = TARGET_SPACING_S; target < lastLegStartS; target += TARGET_SPACING_S) {
    const previous = picks.at(-1);
    let best: Candidate | null = null;
    for (const c of all) {
      if (previous && (c.leg <= previous.leg || c.startS < previous.startS + MIN_SPACING_S)) {
        continue;
      }
      if (!best) {
        best = c;
        continue;
      }
      const d = Math.abs(c.startS - target) - Math.abs(best.startS - target);
      if (d < -1e-6 || (Math.abs(d) <= 1e-6 && count[c.kind] < count[best.kind])) best = c;
    }
    if (!best) break;
    picks.push(best);
    count[best.kind]++;
  }
  return picks;
}

/** Santa's elf-run stands and Ježíšek's angel-run ones, in order of use. */
export const ELF_STAND_NAMES = [
  "Jingle's Eggnog Shack",
  "Tinsel's Nog Stop",
  "Sprinkle's Mug Hut",
  "Pepper's Pit Stop",
  "Buttons' Eggnog Barn",
  "Snowdrop's Snack Shack",
  "Holly's Hot Nog Hut",
  "Cinnamon's Cosy Corner",
  "Twinkle's Toasty Stand",
  "Nutmeg's Nog Nook",
  "Bramble's Brew Booth",
  "Clove's Christmas Cabin",
  "Pippin's Eggnog Point",
] as const;

export const ANGEL_STAND_NAMES = [
  "Gabriel's Cocoa Corner",
  "Seraphina's Cocoa Cabin",
  'Halo Hut Cocoa',
  "Celeste's Starlight Stand",
  "Aurora's Cocoa Nook",
  "Gloria's Warm Welcome",
  "Raphael's Rest Stop",
  "Stella's Cocoa Shelter",
  "Michael's Cloud Kiosk",
  "Angelica's Cocoa Hut",
  "Noel's Heavenly Hut",
  "Lumen's Little Kitchen",
  "Evangeline's Cocoa Cottage",
] as const;

/** Turn the picks into route data; `countryAt` names the country under a stand. */
export function toRefreshments(
  route: Route,
  picks: readonly Candidate[],
  standAt: (leg: number, at: number) => { lng: number; lat: number },
  countryAt: (lng: number, lat: number) => { country: string; countryCode: string },
): Refreshment[] {
  let stand = 0;
  return picks.map((pick, i) => {
    const id = `rf-${String(i + 1).padStart(2, '0')}-${pick.kind}`;
    const base = { id, kind: pick.kind, leg: pick.leg, at: pick.at };
    if (pick.kind === 'air-drop') return { ...base, durationSeconds: durationOf('air-drop') };
    const point = standAt(pick.leg, pick.at);
    const names = {
      santa: ELF_STAND_NAMES[stand % ELF_STAND_NAMES.length] as string,
      jezisek: ANGEL_STAND_NAMES[stand % ANGEL_STAND_NAMES.length] as string,
    };
    stand++;
    return {
      ...base,
      durationSeconds: durationOf('pit-stop'),
      names,
      ...countryAt(point.lng, point.lat),
    };
  });
}
