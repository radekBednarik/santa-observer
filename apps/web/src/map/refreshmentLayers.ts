// The flat refreshments (specs/016 research R7): stand mugs on the map in both views, and over the
// flat gift-bringer an elf biplane (or two angels) with the basket's rope during an air drop and
// a mug badge while he drinks. Builders are pure; MapView feeds the sources.
import {
  refreshmentTimes,
  seasonYear,
  standPoints,
  type Bringer,
  type CurrentRefreshment,
  type JourneyState,
  type Route,
} from '@santa/core';
import type { ExpressionSpecification } from 'maplibre-gl';
import { drinkOf, helperIcon, standIcon } from './refreshmentIcons.ts';
import { santaFeature, type Projection } from './layers.ts';

export const REFRESHMENT_STANDS_SOURCE = 'refreshment-stands';
export const REFRESHMENT_STANDS_LAYER = 'refreshment-stands';
export const REFRESHMENT_OVERLAY_SOURCE = 'refreshment-overlay';
export const REFRESHMENT_HELPER_LAYER = 'refreshment-helper';
export const DRINKING_BADGE_LAYER = 'drinking-badge';

type StandProps = { index: number; name: string; icon: string };
export type Stands = GeoJSON.FeatureCollection<GeoJSON.Point, StandProps>;

const usedCount = (route: Route, nowUtc: number) =>
  refreshmentTimes(route, seasonYear(nowUtc)).filter(
    (t) => t.kind === 'pit-stop' && nowUtc >= t.endUtc,
  ).length;

/** Changes only when a stand gets used or the gift-bringer changes: rebuild the source then. */
export const standsKey = (route: Route, bringer: Bringer, nowUtc: number): string =>
  `${bringer}:${String(usedCount(route, nowUtc))}`;

/** One mug per pit-stop stand; used once its pit stop has ended (FR-010). */
export function standsCollection(route: Route, bringer: Bringer, nowUtc: number): Stands {
  const times = refreshmentTimes(route, seasonYear(nowUtc));
  const drink = drinkOf(bringer);
  return {
    type: 'FeatureCollection',
    features: standPoints(route).map((stand) => {
      const r = route.refreshments?.[stand.index];
      const used = nowUtc >= (times[stand.index]?.endUtc ?? Number.POSITIVE_INFINITY);
      return {
        type: 'Feature',
        id: stand.index,
        properties: {
          index: stand.index,
          name: r?.names?.[bringer] ?? '',
          icon: standIcon(drink, used),
        },
        geometry: { type: 'Point', coordinates: [stand.lng, stand.lat] },
      };
    }),
  };
}

export interface Helper2DPose {
  /** Screen offset of the helper picture from its rest place above the marker (px). */
  offset: [number, number];
  /** The rope and basket hang down to the marker. */
  rope: boolean;
  opacity: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const FLY_FROM: [number, number] = [-60, -50];
const FLY_TO: [number, number] = [60, -50];

/** Where the flat helper is during an air drop (FR-016); null otherwise. */
export function helper2DPose(current: CurrentRefreshment | null): Helper2DPose | null {
  if (current?.kind !== 'air-drop') return null;
  const p = current.phaseProgress;
  switch (current.phase) {
    case 'fly-in': {
      const k = 1 - ease(p);
      return {
        offset: [FLY_FROM[0] * k, FLY_FROM[1] * k],
        rope: false,
        opacity: Math.min(1, p * 4),
      };
    }
    case 'fly-away': {
      const k = ease(p);
      return { offset: [FLY_TO[0] * k, FLY_TO[1] * k], rope: false, opacity: 1 - p };
    }
    default:
      return { offset: [0, 0], rope: true, opacity: 1 };
  }
}

type OverlayProps = {
  kind: 'helper' | 'badge';
  icon: string;
  offset: [number, number];
  opacity: number;
};
export type Overlay = GeoJSON.FeatureCollection<GeoJSON.Point, OverlayProps>;

/** The helper and the drinking badge at the flat gift-bringer's marker. */
export function overlayCollection(
  state: JourneyState,
  bringer: Bringer,
  projection: Projection,
): Overlay {
  const features: Overlay['features'] = [];
  const current = state.refreshment.current;
  const geometry = santaFeature(state, projection).geometry;
  const pose = helper2DPose(current);
  if (pose) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'helper',
        icon: helperIcon(bringer, pose.rope),
        offset: pose.offset,
        opacity: pose.opacity,
      },
      geometry,
    });
  }
  if (current?.phase === 'drinking') {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'badge',
        icon: standIcon(drinkOf(bringer), false),
        offset: [0, 0],
        opacity: 1,
      },
      geometry,
    });
  }
  return { type: 'FeatureCollection', features };
}

export type RefreshmentLayerMap = {
  getSource(id: string): unknown;
  addSource(id: string, source: never): unknown;
  getLayer(id: string): unknown;
  addLayer(layer: never): unknown;
};

const kindIs = (kind: OverlayProps['kind']): ExpressionSpecification => [
  '==',
  ['get', 'kind'],
  kind,
];

/** Sources and layers (idempotent); the pictures are loaded with the journey pictures. */
export function addRefreshmentLayers(map: RefreshmentLayerMap, beforeId?: string): void {
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
  const add = (layer: object) => {
    (map.addLayer as (l: object, before?: string) => unknown)(layer, beforeId);
  };
  for (const id of [REFRESHMENT_STANDS_SOURCE, REFRESHMENT_OVERLAY_SOURCE]) {
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty } as never);
  }
  const symbol = {
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  } as const;
  if (!map.getLayer(REFRESHMENT_STANDS_LAYER)) {
    add({
      id: REFRESHMENT_STANDS_LAYER,
      type: 'symbol',
      source: REFRESHMENT_STANDS_SOURCE,
      layout: {
        ...symbol,
        'icon-image': ['get', 'icon'],
        'icon-anchor': 'bottom',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.55, 6, 0.9],
      },
    });
  }
  if (!map.getLayer(REFRESHMENT_HELPER_LAYER)) {
    add({
      id: REFRESHMENT_HELPER_LAYER,
      type: 'symbol',
      source: REFRESHMENT_OVERLAY_SOURCE,
      filter: kindIs('helper'),
      layout: {
        ...symbol,
        'icon-image': ['get', 'icon'],
        // The rope's end (the image's bottom edge) sits on the marker.
        'icon-anchor': 'bottom',
        'icon-offset': ['get', 'offset'],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 1, 6, 1.3],
      },
      paint: { 'icon-opacity': ['get', 'opacity'] },
    });
  }
  if (!map.getLayer(DRINKING_BADGE_LAYER)) {
    add({
      id: DRINKING_BADGE_LAYER,
      type: 'symbol',
      source: REFRESHMENT_OVERLAY_SOURCE,
      filter: kindIs('badge'),
      layout: {
        ...symbol,
        'icon-image': ['get', 'icon'],
        'icon-anchor': 'bottom-left',
        // Up and to the right of the marker, clear of the sleigh picture.
        'icon-offset': [24, -24],
        'icon-size': 0.65,
      },
    });
  }
}

/** The helper and badge go with the flat gift-bringer picture: the 3D model replaces them. */
export function setRefreshmentOverlayVisible(
  map: {
    getLayer(id: string): unknown;
    setLayoutProperty(id: string, name: string, value: string): unknown;
  },
  visible: boolean,
): void {
  for (const id of [REFRESHMENT_HELPER_LAYER, DRINKING_BADGE_LAYER]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
}

export interface Stand3D {
  lng: number;
  lat: number;
  headingDeg: number;
  used: boolean;
}

const stands3D = new WeakMap<Route, { key: string; list: readonly Stand3D[] }>();

/** The stands for the 3D layer (specs/016 FR-010), rebuilt only when one gets used. */
export function standsFor3D(route: Route, nowUtc: number): readonly Stand3D[] {
  const key = String(usedCount(route, nowUtc));
  const cached = stands3D.get(route);
  if (cached?.key === key) return cached.list;
  const times = refreshmentTimes(route, seasonYear(nowUtc));
  const list = standPoints(route).map((s) => ({
    lng: s.lng,
    lat: s.lat,
    headingDeg: s.headingDeg,
    used: nowUtc >= (times[s.index]?.endUtc ?? Number.POSITIVE_INFINITY),
  }));
  stands3D.set(route, { key, list });
  return list;
}

/**
 * The flat stand mugs (specs/016 FR-011): on the globe the 3D huts replace them, like the flat
 * gifts. They stay in the style, see-through, so a click on a stand still opens its card.
 */
export function setStandIconsShown(
  map: {
    getLayer(id: string): unknown;
    setPaintProperty(id: string, name: string, value: number): unknown;
  },
  shown: boolean,
): void {
  if (map.getLayer(REFRESHMENT_STANDS_LAYER)) {
    map.setPaintProperty(REFRESHMENT_STANDS_LAYER, 'icon-opacity', shown ? 1 : 0);
  }
}
