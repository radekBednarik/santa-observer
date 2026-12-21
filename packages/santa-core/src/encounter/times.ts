// When and where the encounters happen (specs/024 data-model.md "EncounterTime").
import type { EncounterKind } from './phases.ts';
import { ACT_START_SECONDS, ENCOUNTER_PHASES } from './phases.ts';
import type { Route } from '../route/schema.ts';
import { arrivalUtc, departFromStopUtc } from '../route/times.ts';
import { legGeometries, sampleLeg } from '../journey/leg.ts';
import { legPathFraction, pitStopOnLeg } from '../refreshment/times.ts';

export interface EncounterTime {
  /** Index into `route.encounters`. */
  index: number;
  kind: EncounterKind;
  startUtc: number;
  endUtc: number;
  actStartUtc: number;
  actEndUtc: number;
}

const ACT_SECONDS = ENCOUNTER_PHASES[1]?.seconds ?? 60;

const cache = new WeakMap<Route, Map<number, readonly EncounterTime[]>>();

/** Every encounter's times for a season year, in order (memoised; routes are frozen). */
export function encounterTimes(route: Route, year: number): readonly EncounterTime[] {
  let byYear = cache.get(route);
  if (!byYear) {
    byYear = new Map();
    cache.set(route, byYear);
  }
  let times = byYear.get(year);
  if (!times) {
    times = Object.freeze(
      (route.encounters ?? []).map((e, index) => {
        const legStart = departFromStopUtc(route, year, e.leg - 1);
        const flightMs = arrivalUtc(route, year, e.leg) - legStart;
        const startUtc = legStart + e.at * flightMs;
        const actStartUtc = startUtc + ACT_START_SECONDS * 1000;
        return Object.freeze({
          index,
          kind: e.kind,
          startUtc,
          endUtc: startUtc + e.durationSeconds * 1000,
          actStartUtc,
          actEndUtc: actStartUtc + ACT_SECONDS * 1000,
        });
      }),
    );
    byYear.set(year, times);
  }
  return times;
}

export interface EncounterPoint {
  lng: number;
  lat: number;
  headingDeg: number;
}

/**
 * Where the gift-bringer is at the middle of encounter `index` (the log's place, the planner's
 * theme check). Year-independent: a leg's shape in time does not change between seasons.
 */
export function encounterPoint(route: Route, index: number): EncounterPoint | null {
  const e = route.encounters?.[index];
  const leg = e ? legGeometries(route)[e.leg] : undefined;
  if (!e || !leg) return null;
  const year = 2026;
  const legStart = departFromStopUtc(route, year, e.leg - 1);
  const flightMs = arrivalUtc(route, year, e.leg) - legStart;
  const midMs = e.at * flightMs + (e.durationSeconds * 1000) / 2;
  const fraction = legPathFraction(pitStopOnLeg(route, e.leg), midMs, flightMs);
  const sample = sampleLeg(leg, fraction * leg.totalKm);
  return { lng: sample.position.lon, lat: sample.position.lat, headingDeg: sample.headingDeg };
}
