// Journey layers on the single MapLibre map (FR-007). GeoJSON builders are pure and tested; the
// add* function only registers sources and layers.
import type { ExpressionSpecification, GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import {
  bringerRoute,
  daylightAt,
  type SunPosition,
  type Bringer,
  type JourneyState,
  type LngLat,
  type Route,
} from '@santa/core';
import { GIFT_COLOUR_COUNT } from './giftMarkers.ts';
import { refreshmentIconSources } from './refreshmentIcons.ts';
import { encounterIconSources } from './encounterIcons.ts';
import { giftIconPrefix, giftIconSources } from './giftIcons.ts';
import { STARDUST_IMAGE, stardustFrame } from './stardust.ts';
import { SOFT_WRAPPING } from './model/gifts.ts';
import { LIGHTS_IMAGE, LIGHTS_PIXEL_RATIO, lightsFrame } from './lights.ts';
import { glowGradient } from './daynight/glow.ts';

export const TRAVELLED_SOURCE = 'travelled';
/**
 * The same path for its glow, with line metrics for the glow's day/night line-gradient (specs/015
 * R7). Its own source: line metrics on the bulbs' source stretch their line-pattern into streaks.
 */
export const TRAVELLED_GLOW_SOURCE = 'travelled-glow';
/**
 * The current leg (specs/019 R5): the travelled path is drawn in two parts, so the long flown
 * part is only re-sent to the map when a leg ends; these carry the short part up to Santa.
 */
export const TRAVELLED_HEAD_SOURCE = 'travelled-head';
export const TRAVELLED_GLOW_HEAD_SOURCE = 'travelled-glow-head';
export const STOPS_SOURCE = 'stops';
export const STOPS_LAYER = 'stops';
export const AREA_SOURCE = 'area';
/** The flown path: a Christmas-lights string over a soft glow (specs/011 US3). */
export const TRAVELLED_LAYER = 'travelled';
export const TRAVELLED_GLOW_LAYER = 'travelled-glow';
export const TRAVELLED_HEAD_LAYER = 'travelled-head';
export const TRAVELLED_GLOW_HEAD_LAYER = 'travelled-glow-head';
/** Flat gifts on visited cities (specs/011 FR-001), and the ones popping right now (FR-005). */
export const VISITED_GIFTS_LAYER = 'visited-gifts';
export const GIFT_POPS_SOURCE = 'gift-pops';
export const GIFT_POPS_LAYER = 'gift-pops';
/** The gift-bringer's home in 2D (specs/014 FR-013): a house, or Ježíšek's stable. */
export const HOME_SOURCE = 'home';
export const HOME_LAYER = 'home';
export const HOME_ICON = 'home';
export const STABLE_ICON = 'home-stable';

/**
 * 2D display limit for Santa's marker and his travelled path (data-model.md "Path geometry").
 * Web Mercator ends at ±85.05°, and a symbol at that edge is culled at the world boundary, so
 * near the pole he is shown just inside the map; the path uses the same limit to start under him.
 */
export const SANTA_MARKER_MAX_LAT = 82;

export type Projection = 'mercator' | 'globe';

const clampLat = (lat: number, projection: Projection) =>
  projection === 'mercator'
    ? Math.max(-SANTA_MARKER_MAX_LAT, Math.min(SANTA_MARKER_MAX_LAT, lat))
    : lat;

type Point = GeoJSON.Feature<GeoJSON.Point, { heading: number; daylight: number }>;

/** Daylight at a place (specs/015 R6), or full day when no sun is known yet. */
const daylightOf = (sun: SunPosition | undefined, lat: number, lon: number) =>
  sun ? daylightAt(sun, lat, lon) : 1;

/**
 * Night-side dimming of flat pictures (specs/015 FR-014, FR-015) as icon opacity, which reads as
 * dimmer over the dark map: `floor` at full night, 1 by day.
 */
const dimmedBy = (daylight: ExpressionSpecification, floor: number): ExpressionSpecification => [
  '+',
  floor,
  ['*', 1 - floor, daylight],
];
const DAYLIGHT: ExpressionSpecification = ['coalesce', ['get', 'daylight'], 1];
/** The gift-giver and his home keep at least 75% (FR-014), gifts at least 55% (FR-015). */
export const MARKER_FLOOR = 0.75;
const GIFT_FLOOR = 0.55;
type Line = GeoJSON.Feature<GeoJSON.LineString>;
type Stops = GeoJSON.FeatureCollection<GeoJSON.Point, { index: number; name: string }>;

/**
 * Santa's marker (drawn by santaMarker.ts) and the anchor of his flat refreshment overlay; in 2D
 * held at or below SANTA_MARKER_MAX_LAT so it stays visible at home. Its daylight is the one at
 * his true position (specs/015 FR-014).
 */
export function santaFeature(
  state: JourneyState,
  projection: Projection,
  sun?: SunPosition,
): Point {
  const { lat, lon } = state.position;
  const shownLat = clampLat(lat, projection);
  return {
    type: 'Feature',
    properties: { heading: state.headingDeg, daylight: daylightOf(sun, lat, lon) },
    geometry: { type: 'Point', coordinates: [lon, shownLat] },
  };
}

/** The chosen gift-bringer's home, held inside the 2D map like his marker (specs/014). */
export function homeFeature(
  route: Route,
  bringer: Bringer,
  projection: Projection,
  sun?: SunPosition,
) {
  const { lat, lon } = bringerRoute(route, bringer).home;
  return {
    type: 'Feature' as const,
    properties: { daylight: daylightOf(sun, lat, lon) },
    geometry: { type: 'Point' as const, coordinates: [lon, clampLat(lat, projection)] },
  };
}

export function travelledFeature(path: LngLat[], projection: Projection): Line {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: path.map(([lon, lat]) => [lon, clampLat(lat, projection)]),
    },
  };
}

type Pops = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  { index: number; scale: number; daylight: number }
>;

/** Gifts popping right now, each at its stop with its current size factor. */
export function giftPopsCollection(
  route: Route,
  pops: readonly { stopIndex: number; scale: number }[],
  sun?: SunPosition,
): Pops {
  const features: Pops['features'] = [];
  for (const { stopIndex, scale } of pops) {
    const stop = route.stops[stopIndex];
    if (!stop) continue;
    features.push({
      type: 'Feature',
      properties: { index: stopIndex, scale, daylight: daylightOf(sun, stop.lat, stop.lon) },
      geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Daylight of every visited stop, as [stop index, daylight], for the `daylight` feature-state of
 * the flat gifts and the dimming of the 3D gifts (specs/015 FR-015).
 */
export function giftDaylightStates(
  route: Route,
  visitedCount: number,
  sun: SunPosition,
): [number, number][] {
  const count = Math.min(Math.max(0, visitedCount), route.stops.length);
  const states: [number, number][] = [];
  for (let index = 0; index < count; index++) {
    const stop = route.stops[index];
    if (stop) states.push([index, daylightAt(sun, stop.lat, stop.lon)]);
  }
  return states;
}

/** Stops with numeric feature ids (their index) so visited state can be set per feature. */
export function stopsCollection(route: Route): Stops {
  return {
    type: 'FeatureCollection',
    features: route.stops.map((stop, index) => ({
      type: 'Feature',
      id: index,
      properties: { index, name: stop.name },
      geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
    })),
  };
}

const colors = {
  upcoming: '#9fb4d8',
  next: '#ffffff',
  // Warm, unlike the cyan My location ring, so the two stay apart when they mark the same stop.
  nextRing: '#ff8a5c',
  area: '#7ee0ff',
  visited: '#ffd166',
  path: '#ffd166',
  /** Warm white glow under Ježíšek's stardust (specs/012 FR-015). */
  stardustGlow: '#fff1c1',
};

/** The colour of the glow under the chosen gift-bringer's trail (specs/011, specs/012 FR-015). */
export const glowColour = (bringer: Bringer): string =>
  bringer === 'jezisek' ? colors.stardustGlow : colors.path;

/** Load an image element, preferring decode() but falling back to onload (Safari SVG quirk). */
export async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image(64, 64);
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => {
      resolve();
    };
    image.onerror = () => {
      reject(new Error(`Could not load ${src}`));
    };
  });
  image.src = src;
  try {
    await image.decode();
  } catch {
    await loaded;
  }
  return image;
}

/** Gift picture size: about 10 px at world zoom, 22 px zoomed in (64 px image at ratio 2). */
const GIFT_SIZE_MIN = 0.32;
const GIFT_SIZE_MAX = 0.7;
const giftImage = (bringer: Bringer): ExpressionSpecification => [
  'concat',
  giftIconPrefix(bringer),
  [
    'to-string',
    ['%', ['get', 'index'], bringer === 'santa' ? GIFT_COLOUR_COUNT : SOFT_WRAPPING.length],
  ],
];

export type JourneyLayerMap = Pick<
  MaplibreMap,
  'getSource' | 'addSource' | 'getLayer' | 'addLayer' | 'hasImage' | 'addImage'
>;

/**
 * Register journey sources and layers. Idempotent and synchronous up to the icon, so repeated
 * calls (React StrictMode double effects, retries) cannot fail with "source already exists";
 * the pictures load last and a failure only hides that picture, not the path or stops.
 */
export async function addJourneyLayers(
  map: JourneyLayerMap,
  route: Route,
  loadIcon: (src: string) => Promise<HTMLImageElement> = loadImage,
): Promise<void> {
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
  const visited: ExpressionSpecification = ['boolean', ['feature-state', 'visited'], false];
  const next: ExpressionSpecification = ['boolean', ['feature-state', 'next'], false];

  if (!map.getSource(STOPS_SOURCE)) {
    map.addSource(STOPS_SOURCE, { type: 'geojson', data: stopsCollection(route) });
  }
  for (const id of [TRAVELLED_SOURCE, TRAVELLED_HEAD_SOURCE]) {
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty });
  }
  for (const id of [TRAVELLED_GLOW_SOURCE, TRAVELLED_GLOW_HEAD_SOURCE]) {
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty, lineMetrics: true });
  }
  if (!map.getSource(HOME_SOURCE)) map.addSource(HOME_SOURCE, { type: 'geojson', data: empty });
  if (!map.getSource(AREA_SOURCE)) map.addSource(AREA_SOURCE, { type: 'geojson', data: empty });
  if (!map.getSource(GIFT_POPS_SOURCE)) {
    map.addSource(GIFT_POPS_SOURCE, { type: 'geojson', data: empty });
  }

  // The bulbs' pattern is made in code (still frame); MapView animates it in place.
  if (!map.hasImage(LIGHTS_IMAGE)) {
    map.addImage(LIGHTS_IMAGE, lightsFrame(0, true), { pixelRatio: LIGHTS_PIXEL_RATIO });
  }
  // Ježíšek's trail (specs/012), animated in place like the lights.
  if (!map.hasImage(STARDUST_IMAGE)) {
    map.addImage(STARDUST_IMAGE, stardustFrame(0, true), { pixelRatio: LIGHTS_PIXEL_RATIO });
  }
  // Glow under lights, each in two parts: the flown legs, then the current leg (specs/019 R5).
  for (const [id, source] of [
    [TRAVELLED_GLOW_LAYER, TRAVELLED_GLOW_SOURCE],
    [TRAVELLED_GLOW_HEAD_LAYER, TRAVELLED_GLOW_HEAD_SOURCE],
  ] as const) {
    if (map.getLayer(id)) continue;
    map.addLayer({
      id,
      type: 'line',
      source,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      // The colour and its strength come from the line-gradient that MapView rebuilds on each
      // daylight tick (specs/015 FR-016); until then, the day glow.
      paint: {
        'line-color': colors.path,
        'line-gradient': glowGradient([], null, colors.path),
        'line-width': 14,
        'line-blur': 9,
      },
    });
  }
  for (const [id, source] of [
    [TRAVELLED_LAYER, TRAVELLED_SOURCE],
    [TRAVELLED_HEAD_LAYER, TRAVELLED_HEAD_SOURCE],
  ] as const) {
    if (map.getLayer(id)) continue;
    map.addLayer({
      id,
      type: 'line',
      source,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      // The pattern is scaled to the line width: bulbs about 17 px apart, a little more zoomed in.
      paint: {
        'line-pattern': LIGHTS_IMAGE,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 14, 6, 18],
      },
    });
  }
  if (!map.getLayer(STOPS_LAYER)) {
    map.addLayer({
      id: STOPS_LAYER,
      type: 'circle',
      source: STOPS_SOURCE,
      paint: {
        // Visited stops are larger as well as gold, and the next stop is the largest, white with a
        // ring, so the differences are not colour-only (FR-007).
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['zoom'],
          1,
          ['case', next, 5, visited, 3.5, 2.5],
          6,
          ['case', next, 9, visited, 7, 5],
        ],
        'circle-color': ['case', next, colors.next, visited, colors.visited, colors.upcoming],
        // A visited stop is shown by its gift (specs/011 FR-001): the dot stays for clicks only.
        'circle-opacity': ['case', next, 1, visited, 0, 0.6],
        'circle-stroke-color': ['case', next, colors.nextRing, '#06122b'],
        'circle-stroke-width': ['case', next, 2, visited, 0, 0.5],
      },
    });
  }
  const giftLayout = {
    'icon-image': giftImage('santa'),
    'icon-anchor': 'bottom',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  } as const;
  if (!map.getLayer(VISITED_GIFTS_LAYER)) {
    map.addLayer({
      id: VISITED_GIFTS_LAYER,
      type: 'symbol',
      source: STOPS_SOURCE,
      layout: {
        ...giftLayout,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 1, GIFT_SIZE_MIN, 6, GIFT_SIZE_MAX],
      },
      paint: {
        // Hidden while its pop is drawn by the gift-pops layer.
        // Dimmed on the night side (specs/015 FR-015): feature-state set on each daylight tick.
        'icon-opacity': [
          'case',
          ['boolean', ['feature-state', 'popping'], false],
          0,
          visited,
          dimmedBy(['number', ['feature-state', 'daylight'], 1], GIFT_FLOOR),
          0,
        ],
      },
    });
  }
  if (!map.getLayer(GIFT_POPS_LAYER)) {
    map.addLayer({
      id: GIFT_POPS_LAYER,
      type: 'symbol',
      source: GIFT_POPS_SOURCE,
      layout: {
        ...giftLayout,
        'icon-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          1,
          ['*', GIFT_SIZE_MIN, ['get', 'scale']],
          6,
          ['*', GIFT_SIZE_MAX, ['get', 'scale']],
        ],
      },
      paint: { 'icon-opacity': dimmedBy(DAYLIGHT, GIFT_FLOOR) },
    });
  }
  if (!map.getLayer('area')) {
    // Ring around the visitor's chosen stop (My location).
    map.addLayer({
      id: 'area',
      type: 'circle',
      source: AREA_SOURCE,
      paint: {
        // Always outside the next-stop marker (radius 5 to 9 plus its 2 px ring).
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 6, 14],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': colors.area,
        'circle-stroke-width': 2.5,
      },
    });
  }
  if (!map.getLayer(HOME_LAYER)) {
    // Under the sleigh, standing just above the home point: the sleigh waits in front of it.
    map.addLayer({
      id: HOME_LAYER,
      type: 'symbol',
      source: HOME_SOURCE,
      layout: {
        'icon-image': HOME_ICON,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 6, 1.3],
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'icon-opacity': dimmedBy(DAYLIGHT, MARKER_FLOOR) },
    });
  }
  const images = [
    { id: HOME_ICON, url: `${import.meta.env.BASE_URL}icons/home.svg` },
    { id: STABLE_ICON, url: `${import.meta.env.BASE_URL}icons/stable.svg` },
    ...giftIconSources('santa'),
    ...giftIconSources('jezisek'),
    ...refreshmentIconSources(),
    ...encounterIconSources(),
  ];
  await Promise.all(
    images.map(async ({ id, url }) => {
      if (map.hasImage(id)) return;
      try {
        const image = await loadIcon(url);
        if (!map.hasImage(id)) map.addImage(id, image, { pixelRatio: 2 });
      } catch (error) {
        console.error(`Map picture "${id}" could not be loaded:`, error);
      }
    }),
  );
}

export interface BringerStyleMap {
  getLayer(id: string): unknown;
  setLayoutProperty(layer: string, name: string, value: unknown): unknown;
  setPaintProperty(layer: string, name: string, value: unknown): unknown;
}

/** The trail picture of a gift-bringer: Christmas lights or golden stardust (specs/012). */
export const trailImage = (bringer: Bringer): string =>
  bringer === 'jezisek' ? STARDUST_IMAGE : LIGHTS_IMAGE;

/**
 * Dress the journey layers for the chosen gift-bringer (specs/012): his flat picture, his trail
 * and its glow, and his gift pictures on visited cities. Layers not added yet are skipped.
 */
export function applyBringerStyle(map: BringerStyleMap, bringer: Bringer): void {
  const jezisek = bringer === 'jezisek';
  if (map.getLayer(HOME_LAYER)) {
    map.setLayoutProperty(HOME_LAYER, 'icon-image', jezisek ? STABLE_ICON : HOME_ICON);
  }
  for (const id of [TRAVELLED_LAYER, TRAVELLED_HEAD_LAYER]) {
    if (map.getLayer(id)) map.setPaintProperty(id, 'line-pattern', trailImage(bringer));
  }
  for (const id of [TRAVELLED_GLOW_LAYER, TRAVELLED_GLOW_HEAD_LAYER]) {
    if (!map.getLayer(id)) continue;
    map.setPaintProperty(id, 'line-color', glowColour(bringer));
    // Santa's trail is the light string alone: under it the glow read as a yellow line (user
    // feedback on specs/016). Ježíšek keeps the warm glow of his golden stardust (specs/012).
    map.setLayoutProperty(id, 'visibility', jezisek ? 'visible' : 'none');
  }
  for (const id of [VISITED_GIFTS_LAYER, GIFT_POPS_LAYER]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'icon-image', giftImage(bringer));
  }
}

/** Show or hide the flat gift pictures (specs/011: hidden in 3D behind the 3D gifts). */
export function setFlatGiftsVisible(
  map: {
    getLayer(id: string): unknown;
    setLayoutProperty(id: string, name: string, value: string): unknown;
  },
  visible: boolean,
): void {
  for (const id of [VISITED_GIFTS_LAYER, GIFT_POPS_LAYER]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
}

/** Show or hide the flat home picture: with the flat sleigh, the 3D home replaces it (specs/014). */
export function setHomeIconVisible(
  map: {
    getLayer(id: string): unknown;
    setLayoutProperty(id: string, name: string, value: string): unknown;
  },
  visible: boolean,
): void {
  if (!map.getLayer(HOME_LAYER)) return;
  map.setLayoutProperty(HOME_LAYER, 'visibility', visible ? 'visible' : 'none');
}

export const geojsonSource = (map: MaplibreMap, id: string) => map.getSource<GeoJSONSource>(id);

export interface StopClickMap {
  on(type: 'click' | 'mousemove', listener: (event: StopClickEvent) => void): unknown;
  off(type: 'click' | 'mousemove', listener: (event: StopClickEvent) => void): unknown;
  queryRenderedFeatures(
    box: [[number, number], [number, number]],
    options: { layers: string[] },
  ): { properties: Record<string, unknown>; geometry: unknown }[];
  project(lngLat: [number, number]): { x: number; y: number };
  getCenter(): { lng: number };
  getCanvas(): { style: { cursor: string } };
  /** Needed for landmarks only: their layer arrives after the place data (specs/020). */
  getLayer?(id: string): unknown;
}

interface StopClickEvent {
  point: { x: number; y: number };
}

/** Pixels around the pointer that count as hitting a stop (stops are only a few px wide). */
export const STOP_HIT_RADIUS = 12;

/** The value `pick` reads from the point feature of `layer` nearest to `point`, within the radius. */
function nearestPoint<T>(
  map: StopClickMap,
  point: { x: number; y: number },
  layers: string[],
  pick: (properties: Record<string, unknown>) => T | undefined,
): T | null {
  const r = STOP_HIT_RADIUS;
  const features = map.queryRenderedFeatures(
    [
      [point.x - r, point.y - r],
      [point.x + r, point.y + r],
    ],
    { layers },
  );
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const feature of features) {
    const value = pick(feature.properties);
    const geometry = feature.geometry as { type?: string; coordinates?: unknown };
    if (value === undefined || geometry.type !== 'Point') continue;
    // Features carry their canonical longitude even when drawn in a neighbouring world copy;
    // map.project() does not wrap, so move the longitude to the copy nearest the centre.
    const [lon, lat] = geometry.coordinates as [number, number];
    const centerLng = map.getCenter().lng;
    const wrapped = lon + 360 * Math.round((centerLng - lon) / 360);
    const projected = map.project([wrapped, lat]);
    const distance = Math.hypot(projected.x - point.x, projected.y - point.y);
    if (distance <= r && distance < bestDistance) {
      best = value;
      bestDistance = distance;
    }
  }
  return best;
}

/** The stop (or, with `layer`, other indexed point) nearest to `point` within STOP_HIT_RADIUS. */
function nearestStop(
  map: StopClickMap,
  point: { x: number; y: number },
  layer: string = STOPS_LAYER,
): number | null {
  return nearestPoint(map, point, [layer], (p) =>
    typeof p.index === 'number' ? p.index : undefined,
  );
}

/**
 * Select the stop nearest to a click/tap (FR-014), with a generous hit radius for touch; a click
 * away from any stop deselects. Pointer cursor while hovering near a stop.
 */
export function bindStopClicks(
  map: StopClickMap,
  onSelect: (index: number | null) => void,
  /** Refreshment stands (specs/016 FR-012): a hit on one wins over a stop and opens its card. */
  stands?: { layer: string; onSelect: (index: number) => void },
  /**
   * Landmarks (specs/020 FR-009, FR-010): a hit opens its card only when no stand or stop is
   * under the pointer; a click away from everything closes it. The highlighted landmark is on a
   * layer of its own (specs/022).
   */
  landmarks?: { layers: readonly string[]; onSelect: (id: string | null) => void },
): () => void {
  const standAt = (point: { x: number; y: number }) =>
    stands ? nearestStop(map, point, stands.layer) : null;
  const landmarkAt = (point: { x: number; y: number }) => {
    const layers = landmarks?.layers.filter((id) => map.getLayer?.(id)) ?? [];
    return layers.length > 0
      ? nearestPoint(map, point, layers, (p) => (typeof p.id === 'string' ? p.id : undefined))
      : null;
  };
  const onClick = (event: StopClickEvent) => {
    const stand = standAt(event.point);
    if (stand !== null && stands) {
      stands.onSelect(stand);
      return;
    }
    const stop = nearestStop(map, event.point);
    if (stop !== null) {
      onSelect(stop);
      return;
    }
    const landmark = landmarkAt(event.point);
    if (landmark !== null && landmarks) {
      landmarks.onSelect(landmark);
      return;
    }
    onSelect(null);
    landmarks?.onSelect(null);
  };
  const onMove = (event: StopClickEvent) => {
    const hit = standAt(event.point) ?? nearestStop(map, event.point) ?? landmarkAt(event.point);
    map.getCanvas().style.cursor = hit === null ? '' : 'pointer';
  };
  map.on('click', onClick);
  map.on('mousemove', onMove);
  return () => {
    map.off('click', onClick);
    map.off('mousemove', onMove);
  };
}
