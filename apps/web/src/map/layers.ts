// Journey layers on the single MapLibre map (FR-007). GeoJSON builders are pure and tested; the
// add* function only registers sources and layers.
import type { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import type { JourneyState, LngLat, Route } from '@santa/core';

export const SANTA_SOURCE = 'santa';
export const TRAVELLED_SOURCE = 'travelled';
export const STOPS_SOURCE = 'stops';
export const STOPS_LAYER = 'stops';
export const SLEIGH_ICON = 'sleigh';

/** Web Mercator cannot show the poles; clamp for display in 2D only (data-model.md). */
export const MERCATOR_MAX_LAT = 85.05;

export type Projection = 'mercator' | 'globe';

const clampLat = (lat: number, projection: Projection) =>
  projection === 'mercator' ? Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat)) : lat;

type Point = GeoJSON.Feature<GeoJSON.Point, { heading: number }>;
type Line = GeoJSON.Feature<GeoJSON.LineString>;
type Stops = GeoJSON.FeatureCollection<GeoJSON.Point, { index: number; name: string }>;

export function santaFeature(state: JourneyState, projection: Projection): Point {
  return {
    type: 'Feature',
    properties: { heading: state.headingDeg },
    geometry: {
      type: 'Point',
      coordinates: [state.position.lon, clampLat(state.position.lat, projection)],
    },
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
  visited: '#ffd166',
  path: '#ffd166',
};

async function loadSleighIcon(map: MaplibreMap): Promise<void> {
  if (map.hasImage(SLEIGH_ICON)) return;
  const image = new Image(64, 64);
  image.src = '/icons/sleigh.svg';
  await image.decode();
  if (!map.hasImage(SLEIGH_ICON)) map.addImage(SLEIGH_ICON, image, { pixelRatio: 2 });
}

/** Register journey sources and layers. Call after the style has loaded. */
export async function addJourneyLayers(map: MaplibreMap, route: Route): Promise<void> {
  await loadSleighIcon(map);
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

  map.addSource(STOPS_SOURCE, { type: 'geojson', data: stopsCollection(route) });
  map.addSource(TRAVELLED_SOURCE, { type: 'geojson', data: empty });
  map.addSource(SANTA_SOURCE, { type: 'geojson', data: empty });

  map.addLayer({
    id: 'travelled',
    type: 'line',
    source: TRAVELLED_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': colors.path, 'line-width': 2, 'line-opacity': 0.85 },
  });
  map.addLayer({
    id: STOPS_LAYER,
    type: 'circle',
    source: STOPS_SOURCE,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2.5, 6, 5],
      'circle-color': [
        'case',
        ['boolean', ['feature-state', 'visited'], false],
        colors.visited,
        colors.upcoming,
      ],
      'circle-opacity': ['case', ['boolean', ['feature-state', 'visited'], false], 0.95, 0.6],
      'circle-stroke-color': '#06122b',
      'circle-stroke-width': 0.5,
    },
  });
  map.addLayer({
    id: 'santa',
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

export const geojsonSource = (map: MaplibreMap, id: string) => map.getSource<GeoJSONSource>(id);
