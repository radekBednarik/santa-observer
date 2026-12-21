/**
 * Encounter data (specs/024 research R2, task T009).
 *
 *   pnpm --filter @santa/route-data encounters
 *
 * Plans the night's funny encounters on data/route.json and writes them back into it, with
 * `routeVersion` YYYY.4. Deserts and place names come from data/places.json (specs/020).
 * Idempotent: existing encounters are replaced.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { multiPolygon, point } from '@turf/helpers';
import {
  createFlyoverIndex,
  encounterPoint,
  flyoverText,
  legGeometries,
  parsePlaces,
  parseRoute,
  sampleLeg,
  type PlaceData,
  type Route,
} from '@santa/core';
import { serializeRoute } from './enrich.ts';
import { planEncounters, toEncounters } from './encounterPlan.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ROUTE_FILE = `${ROOT}data/route.json`;
const PLACES_FILE = `${ROOT}data/places.json`;

/** Regions a UFO likes: the deserts, and the Great Basin (Nevada's secretive desert). */
export function desertChecker(places: PlaceData, route: Route) {
  const deserts = places.areas
    .filter((a) => a.kind === 'region' && (a.regionType === 'desert' || a.name === 'Great Basin'))
    .map((a) => ({ bbox: a.bbox, feature: multiPolygon(a.polygons) }));
  const legs = legGeometries(route);
  return (leg: number, fraction: number): boolean => {
    const geometry = legs[leg];
    if (!geometry) return false;
    const { position } = sampleLeg(geometry, fraction * geometry.totalKm);
    const { lon, lat } = position;
    return deserts.some(
      ({ bbox: [w, s, e, n], feature }) =>
        lon >= w &&
        lon <= e &&
        lat >= s &&
        lat <= n &&
        booleanPointInPolygon(point([lon, lat]), feature),
    );
  };
}

export function withEncounters(route: Route, places: PlaceData): Route {
  const year = route.routeVersion.split('.')[0] ?? '2026';
  const picks = planEncounters(route, desertChecker(places, route));
  const pending = parseRoute({
    ...route,
    encounters: toEncounters(picks, () => 'pending'),
  });
  const index = createFlyoverIndex(places);
  const encounters = toEncounters(picks, (i) => {
    const at = encounterPoint(pending, i);
    if (!at) throw new Error(`no point for encounter ${String(i)}`);
    return flyoverText(index, { lat: at.lat, lon: at.lng }) || 'the open sky';
  });
  return parseRoute({ ...route, routeVersion: `${year}.4`, encounters });
}

if (import.meta.main) {
  const raw = JSON.parse(readFileSync(ROUTE_FILE, 'utf8')) as Route;
  const { encounters: _old, ...plain } = raw;
  const places = parsePlaces(JSON.parse(readFileSync(PLACES_FILE, 'utf8')));
  const route = withEncounters(parseRoute(plain), places);
  writeFileSync(ROUTE_FILE, serializeRoute(route));
  for (const e of route.encounters ?? []) {
    console.log(`${e.id}  leg ${String(e.leg)}  at ${String(e.at)}  ${e.place}`);
  }
  console.log(`Route ${route.routeVersion}: ${String(route.encounters?.length ?? 0)} encounters.`);
}
