/**
 * Route enrichment (specs/007 research R1-R3, task T004).
 *
 *   pnpm --filter @santa/route-data enrich
 *
 * Reads data/route.json and writes it back as schema v2:
 * - `worldPopulation`: the cited world population the night's gifts add up to;
 * - stop gifts rescaled (largest remainder) so stops carry STOP_SHARE of it;
 * - `landSpans`: the over-land stretches of every flown leg (with the specs/006 departure arcs),
 *   found against Natural Earth 10m land (public domain), downloaded once into .cache/.
 * Idempotent: running it again on its own output gives the same file.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { polygon as turfPolygon } from '@turf/helpers';
import {
  legGeometries,
  parseRoute,
  sampleLeg,
  scaleStopGifts,
  STOP_SHARE,
  type LandSpan,
  type Route,
} from '@santa/core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = `${ROOT}.cache`;
const ROUTE_FILE = `${ROOT}data/route.json`;
const LAND_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson';
const LAND_FILE = 'ne_10m_land.geojson';

/** UN World Population Prospects 2024, medium variant: about 8.30 billion in mid-2026. */
export const WORLD_POPULATION = {
  count: 8_300_000_000,
  source: 'UN World Population Prospects 2024, medium variant, mid-2026 (rounded)',
} as const;

export const BASE_ATTRIBUTION =
  'Contains data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0. Land and sea from Natural Earth (public domain). World population: UN World Population Prospects 2024. Gift counts per place are illustrative.';

/** Path samples at most this far apart (spec assumption: 1-2 km resolution). */
const SAMPLE_KM = 1;
/** Short legs still get this many samples. */
const MIN_SAMPLES = 2000;
/** A land run needs at least this many samples (drops single-sample noise). */
const MIN_RUN_SAMPLES = 2;
const DECIMALS = 1e6;
const CELL_DEG = 10;

/** Point-in-land test with a coarse grid index of polygon bounding boxes. */
export type LandTest = (lon: number, lat: number) => boolean;

interface IndexedPolygon {
  feature: ReturnType<typeof turfPolygon>;
  bbox: [number, number, number, number];
}

function bboxOf(ring: number[][]): [number, number, number, number] {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x = 0, y = 0] of ring) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [minX, minY, maxX, maxY];
}

const cellKey = (lon: number, lat: number) =>
  `${String(Math.floor(lon / CELL_DEG))}|${String(Math.floor(lat / CELL_DEG))}`;

/** Build a land test from a GeoJSON FeatureCollection of (Multi)Polygons. */
export function createLandTest(geojson: {
  features: { geometry: { type: string; coordinates: unknown } | null }[];
}): LandTest {
  const grid = new Map<string, IndexedPolygon[]>();
  const add = (rings: number[][][]) => {
    const outer = rings[0];
    if (!outer || outer.length < 4) return;
    const entry: IndexedPolygon = { feature: turfPolygon(rings), bbox: bboxOf(outer) };
    const [minX, minY, maxX, maxY] = entry.bbox;
    for (let x = Math.floor(minX / CELL_DEG); x <= Math.floor(maxX / CELL_DEG); x++) {
      for (let y = Math.floor(minY / CELL_DEG); y <= Math.floor(maxY / CELL_DEG); y++) {
        const key = `${String(x)}|${String(y)}`;
        const list = grid.get(key) ?? [];
        list.push(entry);
        grid.set(key, list);
      }
    }
  };
  for (const { geometry } of geojson.features) {
    if (geometry?.type === 'Polygon') add(geometry.coordinates as number[][][]);
    if (geometry?.type === 'MultiPolygon') {
      for (const rings of geometry.coordinates as number[][][][]) add(rings);
    }
  }
  return (lon, lat) => {
    const candidates = grid.get(cellKey(lon, lat));
    if (!candidates) return false;
    return candidates.some(
      ({ feature, bbox }) =>
        lon >= bbox[0] &&
        lon <= bbox[2] &&
        lat >= bbox[1] &&
        lat <= bbox[3] &&
        booleanPointInPolygon([lon, lat], feature),
    );
  };
}

/** Over-land spans of one leg from evenly spaced samples (`samples[j]` at fraction j / (n-1)). */
export function spansFromSamples(samples: readonly boolean[]): LandSpan[] {
  const n = samples.length;
  if (n < 2) return [];
  const step = 1 / (n - 1);
  const spans: LandSpan[] = [];
  let runStart = -1;
  for (let j = 0; j <= n; j++) {
    const land = j < n && samples[j] === true;
    if (land && runStart < 0) runStart = j;
    if (!land && runStart >= 0) {
      const runEnd = j - 1;
      if (runEnd - runStart + 1 >= MIN_RUN_SAMPLES) {
        // A run covers half a step either side of its samples, within the leg.
        const start = Math.max(0, (runStart - 0.5) * step);
        const end = Math.min(1, (runEnd + 0.5) * step);
        spans.push([
          Math.round(start * DECIMALS) / DECIMALS,
          Math.round(end * DECIMALS) / DECIMALS,
        ]);
      }
      runStart = -1;
    }
  }
  return spans;
}

/** Over-land spans of every leg of the real flown path (stop legs, then the flight home). */
export function landSpansFor(route: Route, isLand: LandTest): LandSpan[][] {
  return legGeometries(route).map((leg) => {
    if (leg.totalKm <= 0) {
      return isLand(leg.from.lon, leg.from.lat) ? [[0, 1] as LandSpan] : [];
    }
    const n = Math.max(MIN_SAMPLES, Math.ceil(leg.totalKm / SAMPLE_KM)) + 1;
    const samples = Array.from({ length: n }, (_, j) => {
      const { position } = sampleLeg(leg, (j / (n - 1)) * leg.totalKm);
      return isLand(position.lon, position.lat);
    });
    return spansFromSamples(samples);
  });
}

/** Base fields shared by schema v1 and v2 (the generator's output, or a previous enrichment). */
type BaseRoute = Omit<Route, 'schemaVersion' | 'worldPopulation' | 'landSpans'> & {
  schemaVersion: number;
};

/** Turn a generated (v1) or enriched (v2) route into a validated v2 route. */
export function enrichRoute(base: BaseRoute, isLand: LandTest): Route {
  const year = base.routeVersion.split('.')[0] ?? '2026';
  const total = Math.round(WORLD_POPULATION.count * STOP_SHARE);
  const gifts = scaleStopGifts(
    base.stops.map((stop) => stop.gifts),
    total,
  );
  const draft = {
    schemaVersion: 2,
    routeVersion: `${year}.2`,
    home: base.home,
    departureLocalMidnightOffsetMinutes: base.departureLocalMidnightOffsetMinutes,
    dwellSeconds: base.dwellSeconds,
    returnFlightSeconds: base.returnFlightSeconds,
    stops: base.stops.map((stop, i) => ({ ...stop, gifts: gifts[i] as number })),
    attribution: BASE_ATTRIBUTION,
    worldPopulation: { ...WORLD_POPULATION },
    landSpans: [] as LandSpan[][],
  };
  // Leg geometry depends only on stops, home and timing, so it can be built from the draft.
  draft.landSpans = landSpansFor(draft as unknown as Route, isLand);
  return parseRoute(draft);
}

/** JSON with one compact line per leg in `landSpans` (341 legs stay readable in diffs). */
export function serializeRoute(route: Route): string {
  const { landSpans, ...rest } = route;
  const head = JSON.stringify(rest, null, 2).replace(/\n}$/, '');
  const legs = landSpans.map((spans) => `    ${JSON.stringify(spans)}`).join(',\n');
  return `${head},\n  "landSpans": [\n${legs}\n  ]\n}\n`;
}

export async function loadLandTest(): Promise<LandTest> {
  mkdirSync(CACHE, { recursive: true });
  const path = `${CACHE}/${LAND_FILE}`;
  if (!existsSync(path)) {
    console.log(`Downloading ${LAND_FILE} ...`);
    const response = await fetch(LAND_URL, {
      headers: { 'User-Agent': 'santa-observer-route-generator' },
    });
    if (!response.ok) throw new Error(`GET ${LAND_FILE}: HTTP ${String(response.status)}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  return createLandTest(
    JSON.parse(readFileSync(path, 'utf8')) as Parameters<typeof createLandTest>[0],
  );
}

/** Enrich `base` and write data/route.json. */
export async function writeEnrichedRoute(base: BaseRoute): Promise<Route> {
  const route = enrichRoute(base, await loadLandTest());
  writeFileSync(ROUTE_FILE, serializeRoute(route));
  const legs = route.landSpans.filter((spans) => spans.length > 0).length;
  console.log(
    `Enriched route ${route.routeVersion}: ${String(route.stops.length)} stops, ${String(legs)} legs with land, world population ${String(route.worldPopulation.count)}.`,
  );
  return route;
}

if (import.meta.main) {
  await writeEnrichedRoute(JSON.parse(readFileSync(ROUTE_FILE, 'utf8')) as BaseRoute);
}
