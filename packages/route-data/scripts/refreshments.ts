/**
 * Refreshment data (specs/016 research R5, task T014).
 *
 *   pnpm --filter @santa/route-data refreshments
 *
 * Plans the night's eggnog refreshments on data/route.json and writes them back into it, with
 * `routeVersion` YYYY.3. Stand countries come from the nearest GeoNames place (CC BY 4.0, the
 * cache generate.ts downloads). Idempotent: existing refreshments are replaced.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { legGeometries, parseRoute, sampleLeg, type Route } from '@santa/core';
import { serializeRoute } from './enrich.ts';
import { planRefreshments, toRefreshments } from './refreshmentPlan.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ROUTE_FILE = `${ROOT}data/route.json`;
const CITIES_FILE = `${ROOT}.cache/cities1000.txt`;
const COUNTRIES_FILE = `${ROOT}.cache/countryInfo.txt`;

interface Place {
  lat: number;
  lon: number;
  countryCode: string;
}

function readPlaces(): Place[] {
  const places: Place[] = [];
  for (const line of readFileSync(CITIES_FILE, 'utf8').split('\n')) {
    const f = line.split('\t');
    if (f.length < 9 || !f[8]) continue;
    places.push({ lat: Number(f[4]), lon: Number(f[5]), countryCode: f[8] });
  }
  return places;
}

function readCountryNames(): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of readFileSync(COUNTRIES_FILE, 'utf8').split('\n')) {
    if (line.startsWith('#') || !line.trim()) continue;
    const f = line.split('\t');
    if (f[0] && f[4]) names.set(f[0], f[4]);
  }
  return names;
}

const RAD = Math.PI / 180;
/** Squared chord distance on the unit sphere: enough to compare. */
function chord2(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = Math.sin(((bLat - aLat) * RAD) / 2);
  const dLon = Math.sin(((bLon - aLon) * RAD) / 2);
  return dLat * dLat + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * dLon * dLon;
}

export function withRefreshments(route: Route, places: Place[], countries: Map<string, string>) {
  const year = route.routeVersion.split('.')[0] ?? '2026';
  const legs = legGeometries(route);
  const standAt = (leg: number, at: number) => {
    const geometry = legs[leg];
    if (!geometry) throw new Error(`no leg ${String(leg)}`);
    const { position } = sampleLeg(geometry, at * geometry.totalKm);
    return { lng: position.lon, lat: position.lat };
  };
  const countryAt = (lng: number, lat: number) => {
    let best: Place | undefined;
    let bestD = Infinity;
    for (const p of places) {
      const d = chord2(lat, lng, p.lat, p.lon);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) throw new Error('no GeoNames places loaded');
    return {
      country: countries.get(best.countryCode) ?? best.countryCode,
      countryCode: best.countryCode,
    };
  };
  const refreshments = toRefreshments(route, planRefreshments(route), standAt, countryAt);
  return parseRoute({ ...route, routeVersion: `${year}.3`, refreshments });
}

if (import.meta.main) {
  const raw = JSON.parse(readFileSync(ROUTE_FILE, 'utf8')) as Route;
  const { refreshments: _old, ...plain } = raw;
  const route = withRefreshments(parseRoute(plain), readPlaces(), readCountryNames());
  writeFileSync(ROUTE_FILE, serializeRoute(route));
  for (const r of route.refreshments ?? []) {
    console.log(
      `${r.id}  leg ${String(r.leg)}  at ${String(r.at)}  ${r.names ? `${r.names.santa}, ${r.country ?? ''}` : ''}`,
    );
  }
  console.log(
    `Route ${route.routeVersion}: ${String(route.refreshments?.length ?? 0)} refreshments.`,
  );
}
