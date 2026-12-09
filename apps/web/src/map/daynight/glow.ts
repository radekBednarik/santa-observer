// The flown path's glow is stronger on the night side (specs/015 FR-016, research R7). The path is
// one line, so its glow varies along it through a `line-gradient` on `line-progress`, which
// MapLibre measures along the line in projected (web mercator) units, as done here.
import type { ExpressionSpecification } from 'maplibre-gl';
import { daylightAt, type LngLat, type SunPosition } from '@santa/core';
import { mercatorX, mercatorY } from '../model/placement.ts';

export const GLOW_DAY_ALPHA = 0.35;
export const GLOW_NIGHT_ALPHA = 0.7;
/** Enough stops to follow a terminator crossing, few enough to rebuild once a minute. */
export const MAX_GLOW_STOPS = 24;

function rgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const a = Math.round(alpha * 1000) / 1000;
  return `rgba(${String((value >> 16) & 0xff)}, ${String((value >> 8) & 0xff)}, ${String(value & 0xff)}, ${String(a)})`;
}

const alphaFor = (daylight: number) =>
  GLOW_NIGHT_ALPHA + (GLOW_DAY_ALPHA - GLOW_NIGHT_ALPHA) * daylight;

/**
 * A `line-gradient` for the glow under the flown path: its colour with an alpha from 0.35 by day
 * to 0.70 at night, sampled at up to MAX_GLOW_STOPS points evenly along the line. Constant (day)
 * without a sun, and constant for a path too short to have a length.
 */
export function glowGradient(
  path: readonly LngLat[],
  sun: SunPosition | null,
  colour: string,
): ExpressionSpecification {
  const points = path.map(([lon, lat]) => [mercatorX(lon), mercatorY(lat)] as const);
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1] ?? [0, 0];
    const [bx, by] = points[i] ?? [0, 0];
    cumulative.push((cumulative[i - 1] ?? 0) + Math.hypot(bx - ax, by - ay));
  }
  const total = cumulative.at(-1) ?? 0;
  if (!sun || total <= 0) {
    const first = path[0];
    const alpha = sun && first ? alphaFor(daylightAt(sun, first[1], first[0])) : GLOW_DAY_ALPHA;
    return [
      'interpolate',
      ['linear'],
      ['line-progress'],
      0,
      rgba(colour, alpha),
      1,
      rgba(colour, alpha),
    ];
  }
  const expression: unknown[] = ['interpolate', ['linear'], ['line-progress']];
  let segment = 1;
  for (let i = 0; i < MAX_GLOW_STOPS; i++) {
    const progress = i / (MAX_GLOW_STOPS - 1);
    const distance = progress * total;
    while (segment < path.length - 1 && (cumulative[segment] ?? 0) < distance) segment++;
    const startAt = cumulative[segment - 1] ?? 0;
    const length = (cumulative[segment] ?? 0) - startAt;
    const t = length > 0 ? (distance - startAt) / length : 0;
    const [aLon, aLat] = path[segment - 1] ?? [0, 0];
    const [bLon, bLat] = path[segment] ?? [0, 0];
    // Linear between two path points (about 100 km apart): far finer than the daylight changes.
    const lon = aLon + (bLon - aLon) * t;
    const lat = aLat + (bLat - aLat) * t;
    expression.push(progress, rgba(colour, alphaFor(daylightAt(sun, lat, lon))));
  }
  return expression as ExpressionSpecification;
}
