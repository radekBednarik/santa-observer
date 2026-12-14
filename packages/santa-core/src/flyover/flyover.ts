// What lies below a point: "France · Europe", "Mediterranean Sea", "Sahara · Algeria"
// (specs/020 FR-002 to FR-005, research R3). Pure: the same point always gives the same text.
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { multiPolygon, point } from '@turf/helpers';
import type { GeoPoint } from '../route/schema.ts';
import { greatCircleDistanceKm } from '../geo/geo.ts';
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
  /** Label points of the oceans, for the nearest-ocean fallback. */
  readonly oceanLabels: readonly { readonly name: string; readonly at: GeoPoint }[];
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
    oceanLabels: data.areas
      .filter((a) => a.kind === 'ocean' && a.label !== undefined)
      .map((a) => ({ name: a.name, at: { lon: a.label?.[0] ?? 0, lat: a.label?.[1] ?? 0 } })),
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

function nearestOcean(index: FlyoverIndex, at: GeoPoint): string {
  let best = '';
  let bestKm = Infinity;
  for (const ocean of index.oceanLabels) {
    const km = greatCircleDistanceKm(at, ocean.at);
    if (km < bestKm) {
      bestKm = km;
      best = ocean.name;
    }
  }
  return best;
}

/** The readout for a point (research R3 order: lake, sea/ocean, country, continent, ocean). */
export function flyoverText(index: FlyoverIndex, at: GeoPoint): string {
  const lon = normaliseLon(at.lon);
  const lat = Math.max(-90, Math.min(90, at.lat));
  const here = { lon, lat };

  const lake = smallestContaining(index.lakes, lon, lat);
  if (lake) {
    const country = smallestContaining(index.countries, lon, lat);
    return country ? `${lake.name}${FLYOVER_SEPARATOR}${country.name}` : lake.name;
  }

  const marine = smallestContaining(index.marine, lon, lat);
  if (marine) return marine.name;

  const country = smallestContaining(index.countries, lon, lat);
  if (country) {
    const region = smallestContaining(index.regions, lon, lat);
    if (region && region.name !== country.name) {
      return `${region.name}${FLYOVER_SEPARATOR}${country.name}`;
    }
    const tail = country.continent ?? nearestOcean(index, here);
    // Antarctica is both a country and a continent: name it once.
    return tail && tail !== country.name
      ? `${country.name}${FLYOVER_SEPARATOR}${tail}`
      : country.name;
  }

  const continent = smallestContaining(index.continents, lon, lat);
  if (continent) return continent.name;

  return nearestOcean(index, here);
}
