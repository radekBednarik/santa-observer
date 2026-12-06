// Follow Santa (FR-012): while on, keep Santa centred (on the globe with a tilt, specs/003); any
// user-initiated camera change turns it off.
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

/** Camera tilt while following on the globe, so the 3D sleigh team is seen in perspective. */
export const FOLLOW_PITCH_3D = 50;
/**
 * Closest-out zoom while following on the globe: tilted over the whole globe, Santa sits on the
 * horizon and the team is seen edge-on (specs/003 research R8).
 */
export const FOLLOW_MIN_ZOOM_3D = 4;

export interface FollowMap {
  getZoom(): number;
  /** Never given a bearing: north stays up (specs/003 Clarifications). */
  jumpTo(options: { center: [number, number]; pitch: number; zoom?: number }): unknown;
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
  /** The zoom the 3D close-up replaced, given back when following continues in 2D (SC-006). */
  let zoomBeforeCloseUp: number | null = null;
  const stop = () => {
    if (options.isFollowing()) options.stopFollowing();
    // The visitor now owns the camera, zoom included.
    zoomBeforeCloseUp = null;
  };
  const onUserCamera = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent !== undefined) stop();
  };
  for (const type of USER_CAMERA_EVENTS) map.on(type, onUserCamera);
  options.interactionTarget.addEventListener('wheel', stop);

  return {
    update(state) {
      if (!options.isFollowing()) {
        // Turned off (button or gesture): the visitor owns the zoom from here on.
        zoomBeforeCloseUp = null;
        return;
      }
      const projection = options.projection();
      const atHome = state.phase === 'pre-departure' || state.phase === 'returned';
      // Tilted on the globe (specs/003 FR-007); 2D stays flat.
      const pitch = projection === 'globe' ? FOLLOW_PITCH_3D : 0;
      if (projection === 'mercator' && zoomBeforeCloseUp !== null) {
        const zoom = zoomBeforeCloseUp;
        zoomBeforeCloseUp = null;
        const center = atHome
          ? HOME_VIEW_CENTER
          : (santaFeature(state, projection).geometry.coordinates as [number, number]);
        map.jumpTo({ center, pitch, zoom });
        return;
      }
      if (atHome && projection === 'mercator') {
        map.jumpTo({ center: HOME_VIEW_CENTER, pitch });
        return;
      }
      const [lon, lat] = santaFeature(state, projection).geometry.coordinates as [number, number];
      if (projection === 'globe' && map.getZoom() < FOLLOW_MIN_ZOOM_3D) {
        zoomBeforeCloseUp ??= map.getZoom();
        map.jumpTo({ center: [lon, lat], pitch, zoom: FOLLOW_MIN_ZOOM_3D });
        return;
      }
      map.jumpTo({ center: [lon, lat], pitch });
    },
    dispose() {
      for (const type of USER_CAMERA_EVENTS) map.off(type, onUserCamera);
      options.interactionTarget.removeEventListener('wheel', stop);
    },
  };
}
