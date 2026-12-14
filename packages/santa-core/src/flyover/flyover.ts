// What lies below a point: "France · Europe", "Mediterranean Sea", "Sahara · Algeria"
// (specs/020 FR-002 to FR-005, research R3). Pure: the same point always gives the same text.
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { multiPolygon, point } from '@turf/helpers';
import type { GeoPoint } from '../route/schema.ts';
import type { Area, PlaceData } from './places.ts';

/** Between the two names of the readout (space, middle dot, space). */
export const FLYOVER_SEPARATOR = ' · ';

interface IndexedArea {
  readonly area: Area;
  readonly feature: ReturnType<typeof multiPolygon>;
}

export interface FlyoverIndex {
  readonly lakes: readonly IndexedArea[];
  /** Oceans and seas. */
  readonly marine: readonly IndexedArea[];
  readonly countries: readonly IndexedArea[];
  readonly regions: readonly IndexedArea[];
  readonly continents: readonly IndexedArea[];
}

/** Build the lookup index once per data set. */
export function createFlyoverIndex(data: PlaceData): FlyoverIndex {
  const of = (...kinds: Area['kind'][]): IndexedArea[] =>
    data.areas
      .filter((a) => kinds.includes(a.kind))
      // Smallest first (filter made a copy): the first match is the most specific one.
      .sort((a, b) => a.areaKm2 - b.areaKm2)
      .map((area) => ({
        area,
        feature: multiPolygon(area.polygons),
      }));
  return Object.freeze({
    lakes: of('lake'),
    marine: of('sea', 'ocean'),
    countries: of('country'),
    regions: of('region'),
    continents: of('continent'),
  });
}

/** Longitude into [-180, 180]. */
function normaliseLon(lon: number): number {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  // Keep +180 as given (a polygon may end exactly there) instead of turning it into -180.
  return wrapped === -180 && lon > 0 ? 180 : wrapped;
}

function contains(entry: IndexedArea, lon: number, lat: number): boolean {
  const [w, s, e, n] = entry.area.bbox;
  if (lon < w || lon > e || lat < s || lat > n) return false;
  return booleanPointInPolygon(point([lon, lat]), entry.feature);
}

function smallestContaining(
  list: readonly IndexedArea[],
  lon: number,
  lat: number,
): Area | undefined {
  return list.find((entry) => contains(entry, lon, lat))?.area;
}

/** Longitude difference in [-180, 180]: the short way round, across the date line too. */
const wrapDelta = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Squared distance in degrees from a point to a segment, on a plane around the point (longitudes
 * shrunk by cos(lat)). Only used to rank nearby outlines, so the approximation is enough.
 */
function segmentDistance2(lon: number, lat: number, a: number[], b: number[], k: number): number {
  const ax = wrapDelta((a[0] ?? 0) - lon) * k;
  const ay = (a[1] ?? 0) - lat;
  const bx = ax + wrapDelta((b[0] ?? 0) - (a[0] ?? 0)) * k;
  const by = (b[1] ?? 0) - lat;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return x * x + y * y;
}

/** The sea or ocean whose outline is nearest to the point (FR-005 fallback, e.g. a strait). */
function nearestWater(index: FlyoverIndex, lon: number, lat: number): string {
  const k = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
  let best = '';
  let bestD2 = Infinity;
  for (const { area } of index.marine) {
    for (const polygon of area.polygons) {
      for (const ring of polygon) {
        for (let i = 1; i < ring.length; i++) {
          const d2 = segmentDistance2(lon, lat, ring[i - 1] ?? [], ring[i] ?? [], k);
          if (d2 < bestD2) {
            bestD2 = d2;
            best = area.name;
          }
        }
      }
    }
  }
  return best;
}

/**
 * The readout for a point (research R3 order: lake, country, sea/ocean, continent, nearest water).
 * Countries come before seas: where a coarse sea outline overlaps the coast, the land wins.
 */
export function flyoverText(index: FlyoverIndex, at: GeoPoint): string {
  const lon = normaliseLon(at.lon);
  const lat = Math.max(-90, Math.min(90, at.lat));

  const country = smallestContaining(index.countries, lon, lat);
  const lake = smallestContaining(index.lakes, lon, lat);
  if (lake) return country ? `${lake.name}${FLYOVER_SEPARATOR}${country.name}` : lake.name;

  if (country) {
    const region = smallestContaining(index.regions, lon, lat);
    if (region && region.name !== country.name) {
      return `${region.name}${FLYOVER_SEPARATOR}${country.name}`;
    }
    const tail = country.continent ?? nearestWater(index, lon, lat);
    // Antarctica is both a country and a continent: name it once.
    return tail && tail !== country.name
      ? `${country.name}${FLYOVER_SEPARATOR}${tail}`
      : country.name;
  }

  const marine = smallestContaining(index.marine, lon, lat);
  if (marine) return marine.name;

  const continent = smallestContaining(index.continents, lon, lat);
  if (continent) return continent.name;

  return nearestWater(index, lon, lat);
}
