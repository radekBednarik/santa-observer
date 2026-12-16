// Which landmarks the visitor can see now (specs/022 FR-002, research R2).
import { greatCircleDistanceKm } from '@santa/core';
import type { LandmarkFit, LandmarkInView } from './landmarkTour.ts';

/**
 * From here landmark icons are clearly drawn: they fade in from 3.5 to 4 (specs/020 research R6). Not
 * 4: the follow view's furthest zoom is 4, and the globe's camera settles a hair below it.
 */
export const LANDMARK_VIEW_MIN_ZOOM = 3.75;
/** A tile opens only for a landmark this far (px) inside the free part of the map. */
const MARGIN_PX = 24;
/** A point that comes back from the screen further away than this lies behind the horizon. */
const HORIZON_KM = 50;

export interface ViewMap {
  getZoom(): number;
  project(lngLat: [number, number]): { x: number; y: number };
  unproject(point: [number, number]): { lng: number; lat: number };
}

/** A box in CSS px, relative to the map. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const inside = (x: number, y: number, box: Box, margin: number) =>
  x >= box.left - margin &&
  x <= box.right + margin &&
  y >= box.top - margin &&
  y <= box.bottom + margin;

export function landmarksInView(options: {
  map: ViewMap;
  size: { width: number; height: number };
  landmarks: readonly { id: string; at: readonly [number, number] }[];
  /** Panels, buttons and the tile's own place. */
  obstacles: readonly Box[];
  /** Where the gift-bringer is. */
  from: { lon: number; lat: number };
}): LandmarkInView[] {
  const { map, size, obstacles, from } = options;
  if (map.getZoom() < LANDMARK_VIEW_MIN_ZOOM) return [];
  const view: Box = { left: 0, top: 0, right: size.width, bottom: size.height };
  const fitOf = (x: number, y: number): LandmarkFit => {
    if (obstacles.some((box) => inside(x, y, box, 0))) return 'covered';
    const free =
      inside(x, y, view, -MARGIN_PX) && !obstacles.some((box) => inside(x, y, box, MARGIN_PX));
    return free ? 'good' : 'edge';
  };
  const result: LandmarkInView[] = [];
  for (const { id, at } of options.landmarks) {
    const [lon, lat] = at;
    const { x, y } = map.project([lon, lat]);
    if (!inside(x, y, view, 0)) continue;
    // project() also gives a point for the far side of the globe; unproject() gives the near side.
    const back = map.unproject([x, y]);
    const offKm = greatCircleDistanceKm({ lon, lat }, { lon: back.lng, lat: back.lat });
    if (!(offKm <= HORIZON_KM)) continue;
    result.push({ id, distanceKm: greatCircleDistanceKm(from, { lon, lat }), fit: fitOf(x, y) });
  }
  return result;
}
