// The landmark of the open tile stands out on the map (specs/022 FR-006, research R3): its picture
// larger and its name always drawn, in a layer under the journey like every landmark, with a gold
// ring around it. The ring is a DOM marker animated by CSS, so it never makes the map redraw.
import type { FilterSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import type { Landmark } from '@santa/core';
import { LANDMARK_LAYER, landmarkIcon, PLACE_LAYERS } from '../map/placeLayers.ts';

export const HIGHLIGHT_LAYER = 'geo-landmark-highlight';
export const HIGHLIGHT_SOURCE = 'geo-landmark-highlight';

type HighlightLandmark = Pick<Landmark, 'id' | 'name' | 'kind' | 'at'>;

export interface RingOptions {
  element: HTMLElement;
  opacityWhenCovered: string;
  subpixelPositioning: boolean;
}

interface RingMarker {
  setLngLat(lngLat: [number, number]): unknown;
  addTo(map: never): unknown;
  remove(): unknown;
}

export interface HighlightMap {
  getSource(id: string): unknown;
  addSource(id: string, source: never): unknown;
  getLayer(id: string): unknown;
  addLayer(layer: never, before?: string): unknown;
  getLayersOrder(): string[];
  setFilter(layer: string, filter: FilterSpecification | null): unknown;
}

export interface LandmarkHighlight {
  /** Highlight this landmark only; null (or an unknown id) for none. */
  set(id: string | null): void;
  /** Take the ring away; the layer goes with its style. */
  remove(): void;
}

const LAYER: SymbolLayerSpecification = {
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
};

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
  Marker: new (options: RingOptions) => RingMarker;
  landmarks: readonly HighlightLandmark[];
}): LandmarkHighlight {
  const { map, landmarks } = options;
  if (!map.getSource(HIGHLIGHT_SOURCE)) {
    map.addSource(HIGHLIGHT_SOURCE, { type: 'geojson', data: collection() } as never);
  }
  if (!map.getLayer(HIGHLIGHT_LAYER)) {
    const order = map.getLayersOrder();
    const top = Math.max(...PLACE_LAYERS.map((id) => order.indexOf(id)));
    map.addLayer(LAYER as never, top < 0 ? undefined : order[top + 1]);
  }
  const element = document.createElement('div');
  element.className = 'landmark-ring';
  element.dataset.testid = 'landmark-ring';
  element.setAttribute('aria-hidden', 'true');
  const ring = new options.Marker({
    element,
    opacityWhenCovered: '0',
    // The globe turns under the follow camera a little every frame.
    subpixelPositioning: true,
  });

  return {
    set(id) {
      const landmark = landmarks.find((l) => l.id === id);
      const source = map.getSource(HIGHLIGHT_SOURCE) as
        { setData(data: GeoJSON.FeatureCollection): unknown } | undefined;
      source?.setData(collection(landmark));
      if (map.getLayer(LANDMARK_LAYER)) {
        map.setFilter(LANDMARK_LAYER, landmark ? ['!=', ['get', 'id'], landmark.id] : null);
      }
      if (landmark) {
        ring.setLngLat([landmark.at[0], landmark.at[1]]);
        ring.addTo(map as never);
      } else {
        ring.remove();
      }
    },
    remove() {
      ring.remove();
    },
  };
}
