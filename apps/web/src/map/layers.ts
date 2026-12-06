// Journey layers on the single MapLibre map (FR-007). GeoJSON builders are pure and tested; the
// add* function only registers sources and layers.
import type { ExpressionSpecification, GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import type { JourneyState, LngLat, Route } from '@santa/core';

export const SANTA_SOURCE = 'santa';
export const TRAVELLED_SOURCE = 'travelled';
export const STOPS_SOURCE = 'stops';
export const STOPS_LAYER = 'stops';
export const SLEIGH_ICON = 'sleigh';
/** The flat sleigh picture: Santa in 2D, and in 3D until the 3D model is ready. */
export const SANTA_LAYER = 'santa';
export const AREA_SOURCE = 'area';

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

type Point = GeoJSON.Feature<GeoJSON.Point, { heading: number }>;
type Line = GeoJSON.Feature<GeoJSON.LineString>;
type Stops = GeoJSON.FeatureCollection<GeoJSON.Point, { index: number; name: string }>;

/** Santa's marker; in 2D held at or below SANTA_MARKER_MAX_LAT so it stays visible at home. */
export function santaFeature(state: JourneyState, projection: Projection): Point {
  const { lat, lon } = state.position;
  const shownLat = clampLat(lat, projection);
  return {
    type: 'Feature',
    properties: { heading: state.headingDeg },
    geometry: { type: 'Point', coordinates: [lon, shownLat] },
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
};

/** Load an image element, preferring decode() but falling back to onload (Safari SVG quirk). */
async function loadImage(src: string): Promise<HTMLImageElement> {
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

export type JourneyLayerMap = Pick<
  MaplibreMap,
  'getSource' | 'addSource' | 'getLayer' | 'addLayer' | 'hasImage' | 'addImage'
>;

/**
 * Register journey sources and layers. Idempotent and synchronous up to the icon, so repeated
 * calls (React StrictMode double effects, retries) cannot fail with "source already exists";
 * the sleigh icon loads last and its failure only hides the sleigh, not the path or stops.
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
  if (!map.getSource(TRAVELLED_SOURCE)) {
    map.addSource(TRAVELLED_SOURCE, { type: 'geojson', data: empty });
  }
  if (!map.getSource(SANTA_SOURCE)) map.addSource(SANTA_SOURCE, { type: 'geojson', data: empty });
  if (!map.getSource(AREA_SOURCE)) map.addSource(AREA_SOURCE, { type: 'geojson', data: empty });

  if (!map.getLayer('travelled')) {
    map.addLayer({
      id: 'travelled',
      type: 'line',
      source: TRAVELLED_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.path, 'line-width': 2, 'line-opacity': 0.85 },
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
        'circle-opacity': ['case', next, 1, visited, 0.95, 0.6],
        'circle-stroke-color': ['case', next, colors.nextRing, '#06122b'],
        'circle-stroke-width': ['case', next, 2, 0.5],
      },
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
  if (!map.getLayer(SANTA_LAYER)) {
    map.addLayer({
      id: SANTA_LAYER,
      type: 'symbol',
      source: SANTA_SOURCE,
      layout: {
        'icon-image': SLEIGH_ICON,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 6, 1.2],
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  if (map.hasImage(SLEIGH_ICON)) return;
  try {
    const image = await loadIcon(`${import.meta.env.BASE_URL}icons/sleigh.svg`);
    if (!map.hasImage(SLEIGH_ICON)) map.addImage(SLEIGH_ICON, image, { pixelRatio: 2 });
  } catch (error) {
    console.error('Sleigh icon could not be loaded:', error);
  }
}

/** Show or hide the flat sleigh picture (FR-006: exactly one Santa is visible). */
export function setSantaIconVisible(
  map: {
    getLayer(id: string): unknown;
    setLayoutProperty(id: string, name: string, value: string): unknown;
  },
  visible: boolean,
): void {
  if (!map.getLayer(SANTA_LAYER)) return;
  map.setLayoutProperty(SANTA_LAYER, 'visibility', visible ? 'visible' : 'none');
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
}

interface StopClickEvent {
  point: { x: number; y: number };
}

/** Pixels around the pointer that count as hitting a stop (stops are only a few px wide). */
export const STOP_HIT_RADIUS = 12;

/** The stop nearest to `point` within STOP_HIT_RADIUS, or null. */
function nearestStop(map: StopClickMap, point: { x: number; y: number }): number | null {
  const r = STOP_HIT_RADIUS;
  const features = map.queryRenderedFeatures(
    [
      [point.x - r, point.y - r],
      [point.x + r, point.y + r],
    ],
    { layers: [STOPS_LAYER] },
  );
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const feature of features) {
    const index = feature.properties.index;
    const geometry = feature.geometry as { type?: string; coordinates?: unknown };
    if (typeof index !== 'number' || geometry.type !== 'Point') continue;
    // Features carry their canonical longitude even when drawn in a neighbouring world copy;
    // map.project() does not wrap, so move the longitude to the copy nearest the centre.
    const [lon, lat] = geometry.coordinates as [number, number];
    const centerLng = map.getCenter().lng;
    const wrapped = lon + 360 * Math.round((centerLng - lon) / 360);
    const projected = map.project([wrapped, lat]);
    const distance = Math.hypot(projected.x - point.x, projected.y - point.y);
    if (distance <= r && distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Select the stop nearest to a click/tap (FR-014), with a generous hit radius for touch; a click
 * away from any stop deselects. Pointer cursor while hovering near a stop.
 */
export function bindStopClicks(
  map: StopClickMap,
  onSelect: (index: number | null) => void,
): () => void {
  const onClick = (event: StopClickEvent) => {
    onSelect(nearestStop(map, event.point));
  };
  const onMove = (event: StopClickEvent) => {
    map.getCanvas().style.cursor = nearestStop(map, event.point) === null ? '' : 'pointer';
  };
  map.on('click', onClick);
  map.on('mousemove', onMove);
  return () => {
    map.off('click', onClick);
    map.off('mousemove', onMove);
  };
}
