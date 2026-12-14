// Geography names on the map (specs/020 US2, US3; research R6, R7; contracts/ui-and-data.md):
// continents and oceans from far out, seas, natural regions, lakes, rivers and landmarks closer
// in. Static GeoJSON added once per style, below every journey layer, in both projections.
import type {
  ExpressionSpecification,
  Map as MaplibreMap,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import type { Basemap, PlaceData } from '@santa/core';
import { landmarkIconSources } from './landmarkIcons.ts';

export const PLACE_LABELS_SOURCE = 'geo-labels';
export const PLACE_RIVERS_SOURCE = 'geo-rivers';
export const PLACE_LANDMARKS_SOURCE = 'geo-landmarks';

export const LANDMARK_LAYER = 'geo-landmark';
export const RIVER_LABEL_LAYER = 'geo-river-label';
export const REGION_LABEL_LAYER = 'geo-region-label';
export const CONTINENT_LABEL_LAYER = 'geo-continent-label';
export const OCEAN_LABEL_LAYER = 'geo-ocean-label';

/**
 * Bottom to top. MapLibre places the symbols of higher layers first, so where names collide the
 * ocean wins over the continent, the continent over seas and regions, and those over landmarks.
 */
export const PLACE_LAYERS = [
  LANDMARK_LAYER,
  RIVER_LABEL_LAYER,
  REGION_LABEL_LAYER,
  CONTINENT_LABEL_LAYER,
  OCEAN_LABEL_LAYER,
] as const;
export type PlaceLayerId = (typeof PLACE_LAYERS)[number];

/** The basemap layer the place names go right above (research R6). */
export const PLACE_ANCHOR_LAYER = 'city-label';

/**
 * Height tiers as zoom ranges (research R6): far out (the whole globe in view) names continents
 * and oceans only; from the globe's tilted follow view (zoom 4, the horizon and the curvature in
 * view) seas, regions, rivers and landmarks join them while the continent names fade out.
 */
export const FAR_MAX_ZOOM = 4.5;
export const OCEAN_MAX_ZOOM = 5.5;
export const MIDDLE_MIN_ZOOM = 3.5;
export const REGION_MAX_ZOOM = 8;
export const RIVER_MAX_ZOOM = 9;
/** Zoom over which a name fades out before its layer ends. */
const FADE = 0.5;

const ITALIC = ['Noto Sans Italic'];
const BOLD = ['Noto Sans Bold'];
const REGULAR = ['Noto Sans Regular'];

export interface PlaceLabelProperties {
  name: string;
  kind: 'continent' | 'ocean' | 'sea' | 'lake' | 'region';
  /** Bigger areas get lower keys and are placed first within their layer. */
  rank: number;
}

const rankOf = (areaKm2: number) => -Math.round(Math.log10(areaKm2) * 100) / 100;

/** One point per named area with a label point (countries are named by the basemap). */
export function placeLabelFeatures(
  data: PlaceData,
): GeoJSON.FeatureCollection<GeoJSON.Point, PlaceLabelProperties> {
  const features: GeoJSON.Feature<GeoJSON.Point, PlaceLabelProperties>[] = [];
  for (const area of data.areas) {
    if (area.kind === 'country' || !area.label) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [area.label[0], area.label[1]] },
      properties: { name: area.name, kind: area.kind, rank: rankOf(area.areaKm2) },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function riverFeatures(
  data: PlaceData,
): GeoJSON.FeatureCollection<GeoJSON.MultiLineString, { name: string }> {
  return {
    type: 'FeatureCollection',
    features: data.rivers.map((river) => ({
      type: 'Feature',
      geometry: { type: 'MultiLineString', coordinates: river.lines.map((line) => [...line]) },
      properties: { name: river.name },
    })),
  };
}

export const landmarkIcon = (kind: 'natural' | 'built'): string => `geo-landmark-${kind}`;

export interface LandmarkProperties {
  id: string;
  name: string;
  kind: 'natural' | 'built';
  icon: string;
}

export function landmarkFeatures(
  data: PlaceData,
): GeoJSON.FeatureCollection<GeoJSON.Point, LandmarkProperties> {
  return {
    type: 'FeatureCollection',
    features: data.landmarks.map((l) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [l.at[0], l.at[1]] },
      properties: { id: l.id, name: l.name, kind: l.kind, icon: landmarkIcon(l.kind) },
    })),
  };
}

const WATER_NIGHT = '#8fb4ff';
const WATER_SATELLITE = '#c4d8ff';
const LAND_NIGHT = '#d9c9a3';
const LAND_SATELLITE = '#f3e6c4';

/** Paint per layer and basemap (research R7): halos darker and wider over imagery. */
export function placePaint(
  basemap: Basemap,
): Readonly<Record<PlaceLayerId, Record<string, unknown>>> {
  const satellite = basemap === 'satellite';
  const halo = satellite ? '#000814' : '#06122b';
  const haloWidth = satellite ? 1.6 : 1.2;
  const water = satellite ? WATER_SATELLITE : WATER_NIGHT;
  const land = satellite ? LAND_SATELLITE : LAND_NIGHT;
  const base = { 'text-halo-color': halo, 'text-halo-width': haloWidth };
  const regionColour: ExpressionSpecification = [
    'match',
    ['get', 'kind'],
    ['sea', 'lake'],
    water,
    land,
  ];
  return {
    [OCEAN_LABEL_LAYER]: { ...base, 'text-color': water },
    [CONTINENT_LABEL_LAYER]: { ...base, 'text-color': satellite ? '#ffffff' : '#e8f0ff' },
    [REGION_LABEL_LAYER]: { ...base, 'text-color': regionColour },
    [RIVER_LABEL_LAYER]: { ...base, 'text-color': water },
    [LANDMARK_LAYER]: { ...base, 'text-color': satellite ? '#fff3c8' : '#ffe9a8' },
  };
}

/** Text opacity that fades a name out over the last part of its zoom range. */
const fadeOut = (maxZoom: number, full: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  maxZoom - FADE,
  full,
  maxZoom,
  0,
];
/** Text opacity that fades a name in over the first part of its zoom range. */
const fadeInOut = (minZoom: number, maxZoom: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  minZoom,
  0,
  minZoom + FADE,
  1,
  maxZoom - FADE,
  1,
  maxZoom,
  0,
];

const symbol = (
  id: PlaceLayerId,
  source: string,
  basemap: Basemap,
  spec: Omit<SymbolLayerSpecification, 'id' | 'type' | 'source' | 'paint' | 'layout'> & {
    layout: NonNullable<SymbolLayerSpecification['layout']>;
    paint: NonNullable<SymbolLayerSpecification['paint']>;
  },
): SymbolLayerSpecification => ({
  ...spec,
  id,
  type: 'symbol',
  source,
  layout: { 'text-allow-overlap': false, 'text-ignore-placement': false, ...spec.layout },
  paint: { ...placePaint(basemap)[id], ...spec.paint },
});

/** The five layers, bottom to top (contracts/ui-and-data.md). */
export function placeLayerSpecs(basemap: Basemap): SymbolLayerSpecification[] {
  return [
    symbol(LANDMARK_LAYER, PLACE_LANDMARKS_SOURCE, basemap, {
      minzoom: MIDDLE_MIN_ZOOM,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-size': ['interpolate', ['linear'], ['zoom'], MIDDLE_MIN_ZOOM, 0.55, 8, 0.8],
        'icon-allow-overlap': false,
        'text-field': ['get', 'name'],
        'text-font': REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], MIDDLE_MIN_ZOOM, 11, 8, 13],
        'text-anchor': 'top',
        'text-offset': [0, 1.1],
        'text-max-width': 8,
        // The icon may stand alone where its name does not fit.
        'text-optional': true,
      },
      paint: {
        'text-opacity': fadeInOut(MIDDLE_MIN_ZOOM, 24),
        'icon-opacity': fadeInOut(MIDDLE_MIN_ZOOM, 24),
      },
    }),
    symbol(RIVER_LABEL_LAYER, PLACE_RIVERS_SOURCE, basemap, {
      minzoom: MIDDLE_MIN_ZOOM,
      maxzoom: RIVER_MAX_ZOOM,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 400,
        'text-field': ['get', 'name'],
        'text-font': ITALIC,
        'text-size': 11,
        'text-letter-spacing': 0.1,
      },
      paint: { 'text-opacity': fadeInOut(MIDDLE_MIN_ZOOM, RIVER_MAX_ZOOM) },
    }),
    symbol(REGION_LABEL_LAYER, PLACE_LABELS_SOURCE, basemap, {
      minzoom: MIDDLE_MIN_ZOOM,
      maxzoom: REGION_MAX_ZOOM,
      filter: ['match', ['get', 'kind'], ['sea', 'lake', 'region'], true, false],
      layout: {
        'symbol-sort-key': ['get', 'rank'],
        'text-field': ['get', 'name'],
        'text-font': ITALIC,
        'text-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          MIDDLE_MIN_ZOOM,
          12,
          REGION_MAX_ZOOM,
          15,
        ],
        'text-letter-spacing': 0.15,
        'text-max-width': 8,
      },
      paint: { 'text-opacity': fadeInOut(MIDDLE_MIN_ZOOM, REGION_MAX_ZOOM) },
    }),
    symbol(CONTINENT_LABEL_LAYER, PLACE_LABELS_SOURCE, basemap, {
      maxzoom: FAR_MAX_ZOOM,
      filter: ['==', ['get', 'kind'], 'continent'],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD,
        'text-transform': 'uppercase',
        'text-size': ['interpolate', ['linear'], ['zoom'], 1, 14, FAR_MAX_ZOOM, 22],
        'text-letter-spacing': 0.3,
        'text-max-width': 12,
      },
      paint: { 'text-opacity': fadeOut(FAR_MAX_ZOOM, 0.75) },
    }),
    symbol(OCEAN_LABEL_LAYER, PLACE_LABELS_SOURCE, basemap, {
      maxzoom: OCEAN_MAX_ZOOM,
      filter: ['==', ['get', 'kind'], 'ocean'],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ITALIC,
        'text-size': ['interpolate', ['linear'], ['zoom'], 1, 13, OCEAN_MAX_ZOOM, 19],
        'text-letter-spacing': 0.25,
        'text-max-width': 8,
      },
      paint: { 'text-opacity': fadeOut(OCEAN_MAX_ZOOM, 0.9) },
    }),
  ];
}

export type PlaceLayerMap = Pick<
  MaplibreMap,
  'getSource' | 'addSource' | 'getLayer' | 'addLayer' | 'hasImage' | 'addImage' | 'getLayersOrder'
>;

/** Where to insert: the layer right above the anchor when the places were not added yet. */
function insertBefore(map: Pick<MaplibreMap, 'getLayersOrder'>): string | undefined {
  const order = map.getLayersOrder();
  const at = order.indexOf(PLACE_ANCHOR_LAYER);
  return at < 0 ? undefined : order[at + 1];
}

/**
 * Add the place sources, landmark pictures and layers. Idempotent (StrictMode double effects,
 * a re-attach after a view switch). A picture that fails to load only hides that picture.
 */
export async function addPlaceLayers(
  map: PlaceLayerMap,
  data: PlaceData,
  basemap: Basemap,
  loadIcon: (src: string) => Promise<HTMLImageElement | ImageBitmap>,
  /** True once the caller no longer wants the layers (its style may be gone): add nothing. */
  isCancelled: () => boolean = () => false,
): Promise<void> {
  await Promise.all(
    landmarkIconSources().map(async ({ id, url }) => {
      if (map.hasImage(id)) return;
      try {
        const image = await loadIcon(url);
        if (!map.hasImage(id)) map.addImage(id, image, { pixelRatio: 2 });
      } catch (error) {
        console.error(`Map picture "${id}" could not be loaded:`, error);
      }
    }),
  );
  if (isCancelled()) return;
  if (!map.getSource(PLACE_LABELS_SOURCE)) {
    map.addSource(PLACE_LABELS_SOURCE, { type: 'geojson', data: placeLabelFeatures(data) });
  }
  if (!map.getSource(PLACE_RIVERS_SOURCE)) {
    map.addSource(PLACE_RIVERS_SOURCE, { type: 'geojson', data: riverFeatures(data) });
  }
  if (!map.getSource(PLACE_LANDMARKS_SOURCE)) {
    map.addSource(PLACE_LANDMARKS_SOURCE, { type: 'geojson', data: landmarkFeatures(data) });
  }
  const before = PLACE_LAYERS.some((id) => map.getLayer(id)) ? undefined : insertBefore(map);
  for (const layer of placeLayerSpecs(basemap)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer, before);
  }
}

export interface PlacePaintMap {
  getLayer(id: string): unknown;
  setPaintProperty(layer: string, name: string, value: unknown): unknown;
}

/** Restyle the place names for a basemap (specs/020 FR-012); absent layers are skipped. */
export function applyPlacePaint(map: PlacePaintMap, basemap: Basemap): void {
  for (const [id, paint] of Object.entries(placePaint(basemap))) {
    if (!map.getLayer(id)) continue;
    for (const [name, value] of Object.entries(paint)) map.setPaintProperty(id, name, value);
  }
}
