// Great-circle geometry on a spherical Earth (research.md R8), built on @turf/*.
import { bearing } from '@turf/bearing';
import { destination } from '@turf/destination';
import { distance } from '@turf/distance';
import { earthRadius } from '@turf/helpers';
import type { GeoPoint } from '../route/schema.ts';

/** GeoJSON coordinate order: [longitude, latitude]. */
export type LngLat = [lon: number, lat: number];

const KM_PER_RADIAN = earthRadius / 1000;
const toCoord = (p: GeoPoint): LngLat => [p.lon, p.lat];
const isNorthPole = (p: GeoPoint) => p.lat === 90;
const isSouthPole = (p: GeoPoint) => p.lat === -90;

export function greatCircleDistanceKm(a: GeoPoint, b: GeoPoint): number {
  return distance(toCoord(a), toCoord(b), { units: 'kilometers' });
}

/** Initial bearing from `a` toward `b` in degrees, normalised to [0, 360). */
export function initialBearingDeg(a: GeoPoint, b: GeoPoint): number {
  // At a pole every direction is due south (north pole) or due north (south pole).
  if (isNorthPole(a)) return 180;
  if (isSouthPole(a)) return 0;
  const raw = bearing(toCoord(a), toCoord(b));
  const normalised = ((raw % 360) + 360) % 360;
  return normalised === 360 ? 0 : normalised;
}

/**
 * Point at `fraction` (clamped to 0..1) of the great-circle path from `a` to `b`.
 * Travelling distance·f along the initial bearing traces the great circle exactly.
 */
export function interpolateGreatCircle(a: GeoPoint, b: GeoPoint, fraction: number): GeoPoint {
  if (Number.isNaN(fraction)) throw new RangeError('interpolateGreatCircle: fraction is NaN');
  if (fraction <= 0) return { lat: a.lat, lon: a.lon };
  if (fraction >= 1) return { lat: b.lat, lon: b.lon };
  const travelledKm = greatCircleDistanceKm(a, b) * fraction;

  // From a pole the bearing-based formula degenerates (longitude becomes 0); the great circle
  // is simply the meridian of the target.
  if (isNorthPole(a) || isSouthPole(a)) {
    const sign = isNorthPole(a) ? -1 : 1;
    const lat = a.lat + (sign * ((travelledKm / KM_PER_RADIAN) * 180)) / Math.PI;
    return { lat, lon: b.lon };
  }

  const [lon, lat] = destination(toCoord(a), travelledKm, bearing(toCoord(a), toCoord(b)), {
    units: 'kilometers',
  }).geometry.coordinates as LngLat;
  return { lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

/** Points along the great circle from `a` to `b`, at most `stepKm` apart, endpoints included. */
export function densifyLeg(a: GeoPoint, b: GeoPoint, stepKm = 100): LngLat[] {
  if (!(Number.isFinite(stepKm) && stepKm > 0)) {
    throw new RangeError(
      `densifyLeg: stepKm must be a positive finite number, got ${String(stepKm)}`,
    );
  }
  const segments = Math.max(1, Math.ceil(greatCircleDistanceKm(a, b) / stepKm));
  const points: LngLat[] = [];
  for (let i = 0; i <= segments; i++) {
    points.push(toCoord(interpolateGreatCircle(a, b, i / segments)));
  }
  return points;
}

/**
 * Make longitudes continuous (consecutive steps within ±180°) so map renderers draw
 * antimeridian crossings the short way. Returns a new array; latitudes are unchanged.
 */
export function unwrapLongitudes(path: LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  let previous: number | undefined;
  for (const [lon, lat] of path) {
    if (!Number.isFinite(lon))
      throw new RangeError(`unwrapLongitudes: non-finite longitude ${String(lon)}`);
    let unwrapped = lon;
    if (previous !== undefined) {
      // Steps within ±180° are kept exactly as given; larger ones are shifted by whole turns in
      // constant time, so huge inputs cannot loop.
      const step = lon - previous;
      if (Math.abs(step) > 180) unwrapped = lon - 360 * Math.round(step / 360);
    }
    out.push([unwrapped, lat]);
    previous = unwrapped;
  }
  return out;
}
