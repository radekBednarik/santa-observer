/**
 * Place data for the flyover readout and the map's geography names (specs/020 research R1-R5).
 *
 *   pnpm --filter @santa/route-data places
 *
 * Downloads Natural Earth (public domain) into .cache/ once, keeps the features named in
 * research R1, cleans their names, simplifies and rounds their outlines, computes label points,
 * adds data/landmarks.json and writes data/places.json (validated with parsePlaces).
 * Idempotent: the same downloads give the same file.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { area as turfArea } from '@turf/area';
import { multiPolygon } from '@turf/helpers';
import { simplify } from '@turf/simplify';
import polylabel from 'polylabel';
import { parsePlaces, type Area, type Landmark, type PlaceData, type River } from '@santa/core';
import { cleanName, regionTypeOf, slug } from './placeNames.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = `${ROOT}.cache`;
const OUT_FILE = `${ROOT}data/places.json`;
const LANDMARKS_FILE = `${ROOT}data/landmarks.json`;
const NE_BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';

/** Coordinates are rounded to this many decimals (about 1 km). */
const DECIMALS = 2;
/** Douglas-Peucker tolerance in degrees (research R4). */
const TOLERANCE = 0.05;
/** Natural Earth `scalerank` kept for seas and natural regions (research R1). */
const MAX_SCALERANK = 2;
/** Download budget of the written file, gzip (spec SC-005). */
export const MAX_GZIP_BYTES = 600 * 1024;

/**
 * Label points where the pole of inaccessibility lands awkwardly for a world-scale name
 * (research R5), by area id.
 */
const LABEL_OVERRIDES: Readonly<Record<string, [number, number]>> = {
  'continent:asia': [95, 45],
  'continent:europe': [25, 52],
  'continent:north-america': [-100, 45],
  'continent:south-america': [-60, -12],
  'continent:africa': [20, 5],
  'continent:antarctica': [45, -80],
  'continent:australia': [134, -25],
  'ocean:north-pacific-ocean': [-160, 25],
  'ocean:south-pacific-ocean': [-125, -30],
  'ocean:north-atlantic-ocean': [-40, 32],
  'ocean:south-atlantic-ocean': [-15, -25],
  'ocean:indian-ocean': [80, -20],
  'ocean:arctic-ocean': [0, 85],
  'ocean:southern-ocean': [-60, -62],
};

type Position = number[];
type Polygon = Position[][];
type MultiPolygon = Polygon[];

interface NeFeature {
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown } | null;
}

async function download(name: string): Promise<NeFeature[]> {
  mkdirSync(CACHE, { recursive: true });
  const path = `${CACHE}/${name}.geojson`;
  if (!existsSync(path)) {
    console.log(`Downloading ${name} ...`);
    const response = await fetch(`${NE_BASE}${name}.geojson`, {
      headers: { 'User-Agent': 'santa-observer-route-generator' },
    });
    if (!response.ok) throw new Error(`GET ${name}: HTTP ${String(response.status)}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  return (JSON.parse(readFileSync(path, 'utf8')) as { features: NeFeature[] }).features;
}

const prop = (f: NeFeature, ...keys: string[]): string => {
  for (const key of keys) {
    const value = f.properties[key] ?? f.properties[key.toUpperCase()];
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return '';
};

const rank = (f: NeFeature): number =>
  Number(f.properties.scalerank ?? f.properties.SCALERANK ?? 99);

function toMulti(geometry: NeFeature['geometry']): MultiPolygon {
  if (geometry?.type === 'Polygon') return [geometry.coordinates as Polygon];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates as MultiPolygon;
  return [];
}

const roundTo = (n: number) => Math.round(n * 10 ** DECIMALS) / 10 ** DECIMALS;

/** Round a ring and drop repeated points; null when too few points are left. */
function cleanRing(ring: Position[]): Position[] | null {
  const out: Position[] = [];
  for (const [x = 0, y = 0] of ring) {
    const p = [roundTo(x), roundTo(y)];
    const last = out.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  const first = out[0];
  const last = out.at(-1);
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) out.push([...first]);
  return out.length >= 4 ? out : null;
}

function simplifyMulti(polygons: MultiPolygon, tolerance: number): MultiPolygon {
  const simple = simplify(multiPolygon(polygons), { tolerance, highQuality: true });
  const out: MultiPolygon = [];
  for (const polygon of simple.geometry.coordinates) {
    const [outer, ...holes] = polygon.map((ring) => cleanRing(ring));
    if (!outer) continue;
    out.push([outer, ...holes.filter((h): h is Position[] => h !== null)]);
  }
  return out;
}

function bboxOf(polygons: MultiPolygon): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const polygon of polygons) {
    for (const [x = 0, y = 0] of polygon[0] ?? []) {
      w = Math.min(w, x);
      s = Math.min(s, y);
      e = Math.max(e, x);
      n = Math.max(n, y);
    }
  }
  return [w, s, e, n];
}

/** Pole of inaccessibility of the largest polygon (research R5). */
function labelOf(polygons: MultiPolygon): [number, number] {
  let best: Polygon | undefined;
  let bestArea = -1;
  for (const polygon of polygons) {
    const size = turfArea(multiPolygon([polygon]));
    if (size > bestArea) {
      bestArea = size;
      best = polygon;
    }
  }
  const rings = (best ?? []).map((ring) =>
    ring.map(([px = 0, py = 0]): [number, number] => [px, py]),
  );
  const [x = 0, y = 0] = polylabel(rings, 0.05);
  return [roundTo(x), roundTo(y)];
}

interface Draft {
  id: string;
  kind: Area['kind'];
  name: string;
  continent?: string;
  regionType?: string;
  labelled: boolean;
  polygons: MultiPolygon;
}

/** Merge drafts that share an id (Natural Earth splits some regions into several features). */
function merge(drafts: Draft[]): Draft[] {
  const byId = new Map<string, Draft>();
  for (const d of drafts) {
    const seen = byId.get(d.id);
    if (seen) seen.polygons = [...seen.polygons, ...d.polygons];
    else byId.set(d.id, { ...d, polygons: [...d.polygons] });
  }
  return [...byId.values()];
}

function finish(draft: Draft, tolerance: number): Area | null {
  const polygons = simplifyMulti(draft.polygons, tolerance);
  if (polygons.length === 0) return null;
  const areaKm2 = Math.round(turfArea(multiPolygon(draft.polygons)) / 1e6);
  if (areaKm2 <= 0) return null;
  const label = draft.labelled ? (LABEL_OVERRIDES[draft.id] ?? labelOf(polygons)) : undefined;
  return {
    id: draft.id,
    kind: draft.kind,
    name: draft.name,
    ...(draft.continent ? { continent: draft.continent } : {}),
    ...(draft.regionType ? { regionType: draft.regionType } : {}),
    ...(label ? { label } : {}),
    areaKm2,
    bbox: bboxOf(polygons),
    polygons,
  };
}

/** Build the place data from Natural Earth features (pure apart from the inputs). */
export function buildPlaces(input: {
  countries: NeFeature[];
  continents: NeFeature[];
  marine: NeFeature[];
  regions: NeFeature[];
  lakes: NeFeature[];
  rivers: NeFeature[];
  landmarks: Landmark[];
}): PlaceData {
  const countries: Draft[] = input.countries.map((f) => {
    const name = cleanName(prop(f, 'NAME_EN', 'NAME'));
    const continent = prop(f, 'CONTINENT');
    return {
      id: `country:${slug(name)}`,
      kind: 'country',
      name,
      ...(continent && !continent.startsWith('Seven seas') ? { continent } : {}),
      labelled: false,
      polygons: toMulti(f.geometry),
    };
  });
  const countryNames = new Set(countries.map((c) => c.name));

  const continents: Draft[] = input.continents
    .filter((f) => prop(f, 'FEATURECLA') === 'Continent')
    .map((f) => {
      const name = cleanName(prop(f, 'NAME_EN', 'NAME'));
      return {
        id: `continent:${slug(name)}`,
        kind: 'continent',
        name,
        labelled: true,
        polygons: toMulti(f.geometry),
      };
    });

  const marine: Draft[] = input.marine
    .filter((f) => rank(f) <= MAX_SCALERANK)
    .map((f) => {
      const ocean = prop(f, 'featurecla') === 'ocean';
      return {
        id: `${ocean ? 'ocean' : 'marine'}:${slug(prop(f, 'name'))}`,
        kind: ocean ? 'ocean' : 'sea',
        name: cleanName(prop(f, 'name_en', 'name')),
        labelled: true,
        polygons: toMulti(f.geometry),
      };
    });

  const regions: Draft[] = input.regions
    .filter((f) => rank(f) <= MAX_SCALERANK && prop(f, 'FEATURECLA') !== 'Continent')
    .map((f) => {
      const name = cleanName(prop(f, 'NAME_EN', 'NAME'));
      return {
        id: `region:${slug(name)}`,
        kind: 'region' as const,
        name,
        regionType: regionTypeOf(prop(f, 'FEATURECLA')),
        labelled: true,
        polygons: toMulti(f.geometry),
      };
    })
    // "Iceland · Iceland" says nothing: islands named like their country are left out.
    .filter((d) => !countryNames.has(d.name));

  const lakes: Draft[] = input.lakes.map((f) => {
    // `name` is the English one here ("Lake Victoria"; `name_en` says "Nyanza").
    const name = cleanName(prop(f, 'name'));
    return {
      id: `lake:${slug(name)}`,
      kind: 'lake',
      name,
      labelled: true,
      polygons: toMulti(f.geometry),
    };
  });

  const areas = [
    ...merge(continents).map((d) => finish(d, TOLERANCE)),
    ...merge(marine).map((d) => finish(d, TOLERANCE)),
    ...merge(countries).map((d) => finish(d, TOLERANCE / 2)),
    ...merge(regions).map((d) => finish(d, TOLERANCE)),
    ...merge(lakes).map((d) => finish(d, TOLERANCE / 5)),
  ].filter((a): a is Area => a !== null);

  const rivers: River[] = input.rivers.map((f) => {
    const lines =
      f.geometry?.type === 'LineString'
        ? [f.geometry.coordinates as Position[]]
        : ((f.geometry?.coordinates ?? []) as Position[][]);
    return {
      name: cleanName(prop(f, 'name_en', 'name')),
      lines: lines.map((line) => line.map(([x = 0, y = 0]) => [roundTo(x), roundTo(y)])),
    };
  });

  return parsePlaces({ version: 1, areas, rivers, landmarks: input.landmarks });
}

/** One area, river or landmark per line: small diffs, still compact. */
export function serializePlaces(data: PlaceData): string {
  const lines = (items: readonly unknown[]) => items.map((x) => JSON.stringify(x)).join(',\n');
  return `{"version":1,\n"areas":[\n${lines(data.areas)}\n],\n"rivers":[\n${lines(data.rivers)}\n],\n"landmarks":[\n${lines(data.landmarks)}\n]}\n`;
}

export async function writePlaces(): Promise<void> {
  const data = buildPlaces({
    countries: await download('ne_110m_admin_0_countries'),
    continents: await download('ne_110m_geography_regions_polys'),
    marine: await download('ne_50m_geography_marine_polys'),
    regions: await download('ne_50m_geography_regions_polys'),
    lakes: await download('ne_110m_lakes'),
    rivers: await download('ne_110m_rivers_lake_centerlines'),
    landmarks: JSON.parse(readFileSync(LANDMARKS_FILE, 'utf8')) as Landmark[],
  });
  const text = serializePlaces(data);
  writeFileSync(OUT_FILE, text);
  const gzip = gzipSync(text).length;
  const count = (kind: Area['kind']) => data.areas.filter((a) => a.kind === kind).length;
  console.log(
    `Wrote ${String(data.areas.length)} areas (${String(count('country'))} countries, ${String(count('ocean'))} oceans, ${String(count('sea'))} seas, ${String(count('region'))} regions, ${String(count('lake'))} lakes, ${String(count('continent'))} continents), ${String(data.rivers.length)} rivers, ${String(data.landmarks.length)} landmarks: ${String(Math.round(text.length / 1024))} KB, ${String(Math.round(gzip / 1024))} KB gzip.`,
  );
  if (gzip > MAX_GZIP_BYTES) throw new Error('places.json is over the 600 KB gzip budget');
}

if (import.meta.main) {
  await writePlaces();
}
