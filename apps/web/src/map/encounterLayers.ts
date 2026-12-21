// The flat encounter (specs/024 FR-008, research R4): the visitor's picture slides in beside the
// flat gift-bringer, stays through the act and slides away. Nothing for past or future ones.
import type { ExpressionSpecification } from 'maplibre-gl';
import type { CurrentEncounter, EncounterKind, JourneyState } from '@santa/core';
import { santaFeature, type Projection } from './layers.ts';
import { encounterIcon } from './encounterIcons.ts';

export const ENCOUNTER_OVERLAY_SOURCE = 'encounter-overlay';
export const ENCOUNTER_VISITOR_LAYER = 'encounter-visitor';

export interface Visitor2DPose {
  /** Screen offset of the picture's centre from the marker (px). */
  offset: [number, number];
  opacity: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);
/** Up and to the left of the marker: the refreshment badge is up-right, the helper above. */
const REST: [number, number] = [-46, -30];
const FROM: [number, number] = [-130, -60];
const TO: [number, number] = [40, -110];

/**
 * Where the flat visitor is during an encounter; null otherwise. With reduced motion it stays at
 * its rest place and only fades in and out (specs/024 edge case "Reduced motion").
 */
export function visitor2DPose(
  current: CurrentEncounter | null,
  reduced = false,
): Visitor2DPose | null {
  if (!current) return null;
  const p = current.phaseProgress;
  if (reduced) {
    const opacity =
      current.phase === 'arrive' ? Math.min(1, p * 4) : current.phase === 'leave' ? 1 - p : 1;
    return { offset: REST, opacity };
  }
  const at = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  switch (current.phase) {
    case 'arrive':
      return { offset: at(FROM, REST, ease(p)), opacity: Math.min(1, p * 4) };
    case 'act':
      return { offset: REST, opacity: 1 };
    case 'leave':
      return { offset: at(REST, TO, ease(p)), opacity: 1 - p };
  }
}

type OverlayProps = {
  kind: EncounterKind;
  icon: string;
  offset: [number, number];
  opacity: number;
};
export type EncounterOverlay = GeoJSON.FeatureCollection<GeoJSON.Point, OverlayProps>;

export function encounterOverlay(
  state: JourneyState,
  projection: Projection,
  reduced = false,
): EncounterOverlay {
  const current = state.encounter.current;
  const pose = visitor2DPose(current, reduced);
  if (!current || !pose) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          kind: current.kind,
          icon: encounterIcon(current.kind),
          offset: pose.offset,
          opacity: pose.opacity,
        },
        geometry: santaFeature(state, projection).geometry,
      },
    ],
  };
}

export type EncounterLayerMap = {
  getSource(id: string): unknown;
  addSource(id: string, source: never): unknown;
  getLayer(id: string): unknown;
  addLayer(layer: never): unknown;
};

/**
 * Source and layer (idempotent). The layer is never queried for clicks (FR-015): taps go through
 * to the map, stops and stands as before.
 */
export function addEncounterLayers(map: EncounterLayerMap, beforeId?: string): void {
  if (!map.getSource(ENCOUNTER_OVERLAY_SOURCE)) {
    map.addSource(ENCOUNTER_OVERLAY_SOURCE, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    } as never);
  }
  if (map.getLayer(ENCOUNTER_VISITOR_LAYER)) return;
  const size: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 1, 0.75, 6, 1];
  (map.addLayer as (l: object, before?: string) => unknown)(
    {
      id: ENCOUNTER_VISITOR_LAYER,
      type: 'symbol',
      source: ENCOUNTER_OVERLAY_SOURCE,
      layout: {
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-image': ['get', 'icon'],
        'icon-offset': ['get', 'offset'],
        'icon-size': size,
      },
      paint: { 'icon-opacity': ['get', 'opacity'] },
    },
    beforeId,
  );
}

/** The flat visitor goes with the flat gift-bringer picture: the 3D figures replace it. */
export function setEncounterOverlayVisible(
  map: {
    getLayer(id: string): unknown;
    setLayoutProperty(id: string, name: string, value: string): unknown;
  },
  visible: boolean,
): void {
  if (map.getLayer(ENCOUNTER_VISITOR_LAYER)) {
    map.setLayoutProperty(ENCOUNTER_VISITOR_LAYER, 'visibility', visible ? 'visible' : 'none');
  }
}
