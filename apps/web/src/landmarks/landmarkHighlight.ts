// The landmark of the open tile stands out on the map (specs/022 FR-006, research R3): its picture
// larger and its name always drawn, with a pulsing gold ring around it. All of it is drawn by the map,
// under the journey like every landmark. A DOM ring would have to be moved every frame.
import type {
  CircleLayerSpecification,
  FilterSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import type { Landmark } from '@santa/core';
import { TRAVELLED_GLOW_LAYER } from '../map/layers.ts';
import { LANDMARK_LAYER, landmarkIcon, PLACE_LAYERS } from '../map/placeLayers.ts';

export const HIGHLIGHT_LAYER = 'geo-landmark-highlight';
export const HIGHLIGHT_SOURCE = 'geo-landmark-highlight';
export const RING_LAYER = 'geo-landmark-ring';
export const PULSE_LAYER = 'geo-landmark-pulse';

export const RING_PX = 22;
/** One pulse: the ring grows to 1.8 times its size and fades, animated by the map itself. */
const PULSE_MS = 1700;
/** Back at the start, the pulse waits for the map to draw it there. */
const REST_MS = 150;

type HighlightLandmark = Pick<Landmark, 'id' | 'name' | 'kind' | 'at'>;

export interface HighlightMap {
  getSource(id: string): unknown;
  addSource(id: string, source: never): unknown;
  getLayer(id: string): unknown;
  addLayer(layer: never, before?: string): unknown;
  getLayersOrder(): string[];
  moveLayer(id: string, before?: string): unknown;
  setFilter(layer: string, filter: FilterSpecification | null): unknown;
  setPaintProperty(layer: string, name: string, value: unknown): unknown;
}

export interface LandmarkHighlight {
  /** Highlight this landmark only; null (or an unknown id) for none. */
  set(id: string | null): void;
  /** Back above the night shading, after that was added (again). */
  raise(): void;
  /** Stop the pulse; the layers go with their style. */
  remove(): void;
}

const ring = (id: string, paint: CircleLayerSpecification['paint']): CircleLayerSpecification => ({
  id,
  type: 'circle',
  source: HIGHLIGHT_SOURCE,
  paint: {
    'circle-radius': RING_PX,
    'circle-stroke-color': '#f6c945',
    'circle-stroke-width': 3,
    ...paint,
  },
});

const LAYERS: (SymbolLayerSpecification | CircleLayerSpecification)[] = [
  ring(PULSE_LAYER, { 'circle-color': 'transparent', 'circle-stroke-opacity': 0 }),
  // A dark disc keeps the ring readable on bright imagery.
  ring(RING_LAYER, { 'circle-color': '#000814', 'circle-opacity': 0.35 }),
  {
    id: HIGHLIGHT_LAYER,
    type: 'symbol',
    source: HIGHLIGHT_SOURCE,
    layout: {
      'icon-image': ['get', 'icon'],
      // 1.6 times the normal landmark picture.
      'icon-size': ['interpolate', ['linear'], ['zoom'], 3.5, 0.88, 8, 1.28],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 3.5, 13, 8, 15],
      'text-anchor': 'top',
      // Below the ring.
      'text-offset': [0, 1.8],
      'text-max-width': 8,
      'text-allow-overlap': true,
      // The picture does not wait for the name's glyphs.
      'text-optional': true,
    },
    // Readable on the night map and on imagery alike.
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#000814', 'text-halo-width': 1.8 },
  },
];

function collection(landmark?: HighlightLandmark): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: landmark
      ? [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [...landmark.at] },
            properties: {
              id: landmark.id,
              name: landmark.name,
              icon: landmarkIcon(landmark.kind),
            },
          },
        ]
      : [],
  };
}

/** Call once the place layers are on the map. */
export function createLandmarkHighlight(options: {
  map: HighlightMap;
  landmarks: readonly HighlightLandmark[];
  /** The ring does not move: reduced motion or low quality. */
  isStill: () => boolean;
}): LandmarkHighlight {
  const { map, landmarks } = options;
  if (!map.getSource(HIGHLIGHT_SOURCE)) {
    map.addSource(HIGHLIGHT_SOURCE, { type: 'geojson', data: collection() } as never);
  }
  const order = map.getLayersOrder();
  const top = Math.max(...PLACE_LAYERS.map((id) => order.indexOf(id)));
  for (const layer of LAYERS) {
    if (!map.getLayer(layer.id)) map.addLayer(layer as never, top < 0 ? undefined : order[top + 1]);
  }

  let timer: number | undefined;
  let atRest = true;
  /** Send the pulse ring to a radius and opacity; the map animates it over `ms`. */
  const pulse = (radius: number, opacity: number, ms: number) => {
    for (const [name, value] of [
      ['circle-radius', radius],
      ['circle-stroke-opacity', opacity],
    ] as const) {
      map.setPaintProperty(PULSE_LAYER, `${name}-transition`, { duration: ms, delay: 0 });
      map.setPaintProperty(PULSE_LAYER, name, value);
    }
    atRest = ms === 0 && opacity === 0;
  };
  const stop = () => {
    window.clearTimeout(timer);
    timer = undefined;
  };
  const start = () => {
    const still = options.isStill();
    if (!still) pulse(RING_PX, 0.9, 0);
    else if (!atRest) pulse(RING_PX, 0, 0);
    timer = window.setTimeout(() => {
      if (!still) pulse(RING_PX * 1.8, 0, PULSE_MS);
      timer = window.setTimeout(start, PULSE_MS);
    }, REST_MS);
  };

  // Just under the journey, whose layers may be added after this.
  const raise = () => {
    if (!map.getLayer(TRAVELLED_GLOW_LAYER)) return;
    for (const { id } of LAYERS) map.moveLayer(id, TRAVELLED_GLOW_LAYER);
  };
  raise();

  return {
    raise,
    set(id) {
      const landmark = landmarks.find((l) => l.id === id);
      const source = map.getSource(HIGHLIGHT_SOURCE) as
        { setData(data: GeoJSON.FeatureCollection): unknown } | undefined;
      source?.setData(collection(landmark));
      if (map.getLayer(LANDMARK_LAYER)) {
        map.setFilter(LANDMARK_LAYER, landmark ? ['!=', ['get', 'id'], landmark.id] : null);
      }
      stop();
      if (!landmark) return;
      start();
    },
    remove: stop,
  };
}
