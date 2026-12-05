// Follow Santa (FR-012): while on, keep Santa centred; any user-initiated camera change turns it
// off.
import type { JourneyState } from '@santa/core';
import { santaFeature, type Projection } from './layers.ts';

/**
 * Camera events that can come from the user. MapLibre sets `originalEvent` only for those, so our
 * own jumpTo calls are ignored. `movestart` covers keyboard panning (easeTo with a keydown).
 */
export const USER_CAMERA_EVENTS = [
  'movestart',
  'dragstart',
  'zoomstart',
  'rotatestart',
  'pitchstart',
] as const;

export interface FollowMap {
  jumpTo(options: { center: [number, number] }): unknown;
  on(type: string, listener: (event: { originalEvent?: unknown }) => void): unknown;
  off(type: string, listener: (event: { originalEvent?: unknown }) => void): unknown;
}

/**
 * 2D camera while Santa is at home (before departure, after return). Web Mercator pins the pole
 * to the map's top edge; aiming at it lets MapLibre stop the camera with that edge exactly at the
 * top of the viewport, so the (top-anchored) Santa marker hangs fully visible on any screen
 * height while the rest of the view shows the route below.
 */
export const HOME_VIEW_CENTER: [number, number] = [0, 85];

export interface FollowController {
  /** Frame listener: re-centre on Santa while following. */
  update(state: JourneyState): void;
  dispose(): void;
}

export function createFollowController(options: {
  map: FollowMap;
  isFollowing: () => boolean;
  stopFollowing: () => void;
  projection: () => Projection;
  /**
   * The map's canvas container. A single mouse-wheel notch zooms through a path that emits
   * zoomstart without originalEvent, so wheel input is detected directly.
   */
  interactionTarget: EventTarget;
}): FollowController {
  const { map } = options;
  const stop = () => {
    if (options.isFollowing()) options.stopFollowing();
  };
  const onUserCamera = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent !== undefined) stop();
  };
  for (const type of USER_CAMERA_EVENTS) map.on(type, onUserCamera);
  options.interactionTarget.addEventListener('wheel', stop);

  return {
    update(state) {
      if (!options.isFollowing()) return;
      const projection = options.projection();
      const atHome = state.phase === 'pre-departure' || state.phase === 'returned';
      if (atHome && projection === 'mercator') {
        map.jumpTo({ center: HOME_VIEW_CENTER });
        return;
      }
      const [lon, lat] = santaFeature(state, projection).geometry.coordinates as [number, number];
      map.jumpTo({ center: [lon, lat] });
    },
    dispose() {
      for (const type of USER_CAMERA_EVENTS) map.off(type, onUserCamera);
      options.interactionTarget.removeEventListener('wheel', stop);
    },
  };
}
