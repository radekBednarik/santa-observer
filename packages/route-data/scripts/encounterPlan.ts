/**
 * Encounter planner (specs/024 research R2): about one funny encounter every 2 hours, halfway
 * between the refreshment targets, with a seeded jitter so they feel random. Kinds come from a
 * seeded bag of all seven, so every kind happens; stork, geese and jets fly over land and the UFO
 * prefers a desert. Pure and deterministic; the CLI in encounters.ts adds the place names.
 */
import {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  ENCOUNTER_KINDS,
  ENCOUNTER_SECONDS,
  legPathFraction,
  pitStopOnLeg,
  refreshmentTimes,
  type Encounter,
  type EncounterKind,
  type Route,
} from '@santa/core';

export const SEED = 0x5a17a;
export const FIRST_TARGET_S = 3600;
export const TARGET_SPACING_S = 2 * 3600;
export const JITTER_S = 20 * 60;
/** Never closer than this to the previous encounter. */
export const MIN_SPACING_S = 3600;
/** Never further than this from the previous one (SC-004). */
export const MAX_GAP_S = 2.5 * 3600;
/** A candidate this close to its target is "near" (a theme may pull it this far). */
export const NEAR_S = 45 * 60;
/** Flight kept free before and after an encounter on its leg. */
export const LEG_MARGIN_S = 60;
/** Clearance from every refreshment window. */
export const REFRESHMENT_CLEARANCE_S = 10 * 60;
/** Candidate starts per leg. */
const SAMPLES = 3;

const YEAR = 2026;

/** Kinds that must happen over land. */
export const LAND_KINDS: ReadonlySet<EncounterKind> = new Set(['stork', 'geese', 'jets']);

export interface EncounterCandidate {
  leg: number;
  at: number;
  /** Seconds after departure. */
  startS: number;
  /** Over land at the encounter's middle. */
  land: boolean;
  /** Over a desert at the encounter's middle. */
  desert: boolean;
}

export interface EncounterPick extends EncounterCandidate {
  kind: EncounterKind;
}

/** mulberry32: a tiny seeded PRNG, enough for shuffling seven kinds. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Every possible encounter start: a few per leg between delivery stops, inside the flight with a
 * margin, clear of the refreshments. `desertAt` says whether a path fraction of a leg is over a
 * desert.
 */
export function encounterCandidates(
  route: Route,
  desertAt: (leg: number, pathFraction: number) => boolean,
): EncounterCandidate[] {
  const departure = departureUtc(route, YEAR);
  const refreshments = refreshmentTimes(route, YEAR).map((t) => [
    (t.startUtc - departure) / 1000 - REFRESHMENT_CLEARANCE_S,
    (t.endUtc - departure) / 1000 + REFRESHMENT_CLEARANCE_S,
  ]);
  const list: EncounterCandidate[] = [];
  for (let leg = 1; leg < route.stops.length; leg++) {
    const legStart = departFromStopUtc(route, YEAR, leg - 1);
    const flightS = (arrivalUtc(route, YEAR, leg) - legStart) / 1000;
    const room = flightS - ENCOUNTER_SECONDS - 2 * LEG_MARGIN_S;
    if (room <= 0) continue;
    const offsetS = (legStart - departure) / 1000;
    const pit = pitStopOnLeg(route, leg);
    const spans = route.landSpans[leg] ?? [];
    for (let i = 0; i < SAMPLES; i++) {
      const startInLeg = LEG_MARGIN_S + (room * (i + 0.5)) / SAMPLES;
      const startS = offsetS + startInLeg;
      const endS = startS + ENCOUNTER_SECONDS;
      if (refreshments.some(([from, to]) => (from as number) < endS && (to as number) > startS)) {
        continue;
      }
      const midMs = (startInLeg + ENCOUNTER_SECONDS / 2) * 1000;
      const fraction = legPathFraction(pit, midMs, flightS * 1000);
      list.push({
        leg,
        at: round6(startInLeg / flightS),
        startS,
        land: spans.some(([a, b]) => fraction >= a && fraction <= b),
        desert: desertAt(leg, fraction),
      });
    }
  }
  return list;
}

const fits = (kind: EncounterKind, c: EncounterCandidate) => !LAND_KINDS.has(kind) || c.land;

/**
 * One encounter per target time: kinds from a seeded bag, the candidate nearest the target that
 * suits the kind. Throws if a kind could not be placed (FR-002).
 */
export function planEncounters(
  route: Route,
  desertAt: (leg: number, pathFraction: number) => boolean,
  seed = SEED,
): EncounterPick[] {
  const random = mulberry32(seed);
  const all = encounterCandidates(route, desertAt);
  const departure = departureUtc(route, YEAR);
  const lastLegStartS = (departFromStopUtc(route, YEAR, route.stops.length - 2) - departure) / 1000;
  const shuffled = (): EncounterKind[] => {
    const kinds = [...ENCOUNTER_KINDS];
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j] as EncounterKind, kinds[i] as EncounterKind];
    }
    return kinds;
  };
  let bag: EncounterKind[] = [];
  const picks: EncounterPick[] = [];
  for (let slot = 0; ; slot++) {
    const target = FIRST_TARGET_S + slot * TARGET_SPACING_S + (random() * 2 - 1) * JITTER_S;
    if (target >= lastLegStartS) break;
    const previous = picks.at(-1);
    const lastKind = previous?.kind;
    if (bag.length === 0) {
      bag = shuffled();
      // A refill never repeats the kind just shown.
      if (bag[0] === lastKind) bag.push(bag.shift() as EncounterKind);
    }
    const eligible = all.filter((c) =>
      previous
        ? c.startS >= previous.startS + MIN_SPACING_S && c.startS <= previous.startS + MAX_GAP_S
        : c.startS <= MAX_GAP_S,
    );
    if (eligible.length === 0) break;
    const byDistance = [...eligible].sort(
      (a, b) => Math.abs(a.startS - target) - Math.abs(b.startS - target),
    );
    const near = byDistance.filter((c) => Math.abs(c.startS - target) <= NEAR_S);
    const pool = near.length > 0 ? near : byDistance;
    let choice: EncounterPick | null = null;
    // A desert nearby and a UFO still in the bag: the UFO goes there (FR-004).
    const desert = pool.find((c) => c.desert);
    if (desert && bag.includes('ufo') && lastKind !== 'ufo') choice = { ...desert, kind: 'ufo' };
    for (const kind of bag) {
      if (choice) break;
      if (kind === lastKind) continue;
      const c = pool.find((x) => fits(kind, x)) ?? byDistance.find((x) => fits(kind, x));
      if (c) choice = { ...c, kind };
    }
    if (!choice) break;
    const picked = choice.kind;
    bag = bag.filter((k) => k !== picked);
    picks.push(choice);
  }
  for (const kind of ENCOUNTER_KINDS) {
    if (!picks.some((p) => p.kind === kind)) throw new Error(`no '${kind}' encounter placed`);
  }
  return picks;
}

/** Turn the picks into route data; `placeAt` names what lies below the encounter's middle. */
export function toEncounters(
  picks: readonly EncounterPick[],
  placeAt: (index: number, pick: EncounterPick) => string,
): Encounter[] {
  const seen = new Map<EncounterKind, number>();
  return picks.map((pick, i) => {
    const caption = seen.get(pick.kind) ?? 0;
    seen.set(pick.kind, caption + 1);
    return {
      id: `en-${String(i + 1).padStart(2, '0')}-${pick.kind}`,
      kind: pick.kind,
      leg: pick.leg,
      at: pick.at,
      durationSeconds: ENCOUNTER_SECONDS,
      caption,
      place: placeAt(i, pick),
    };
  });
}
