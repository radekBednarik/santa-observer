// Follow Santa (FR-012): while on, keep Santa centred. In 2D any user-initiated camera change
// turns it off; on the globe the visitor may turn, tilt and zoom while following (specs/005).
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
  getBearing(): number;
  getPitch(): number;
  jumpTo(options: {
    center: [number, number];
    pitch?: number;
    bearing?: number;
    zoom?: number;
  }): unknown;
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
  /** Following and projection of the last frame, to tell when following (re)starts on the globe. */
  let wasFollowing = false;
  let lastProjection: Projection | null = null;

  // 2D: any user camera change hands the camera to the visitor (specs/001 FR-012). On the globe
  // the visitor steers the camera while following (specs/005 FR-004); only a user zoom takes
  // over the zoom, so the close-up is not given back afterwards.
  const onUserInput = (zoomed: boolean) => {
    if (options.projection() === 'globe') {
      if (zoomed) zoomBeforeCloseUp = null;
      return;
    }
    if (options.isFollowing()) options.stopFollowing();
    // The visitor now owns the camera, zoom included.
    zoomBeforeCloseUp = null;
  };
  const listeners = USER_CAMERA_EVENTS.map((type) => {
    const listener = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent !== undefined) onUserInput(type === 'zoomstart');
    };
    map.on(type, listener);
    return [type, listener] as const;
  });
  const onWheel = () => {
    onUserInput(true);
  };
  options.interactionTarget.addEventListener('wheel', onWheel);

  return {
    update(state) {
      const following = options.isFollowing();
      const projection = options.projection();
      const started = following && (!wasFollowing || lastProjection !== projection);
      wasFollowing = following;
      lastProjection = projection;
      if (!following) {
        // Turned off (button or gesture): the visitor owns the zoom from here on.
        zoomBeforeCloseUp = null;
        return;
      }
      const atHome = state.phase === 'pre-departure' || state.phase === 'returned';
      if (projection === 'mercator') {
        // 2D stays flat (specs/003 FR-007).
        const center = atHome
          ? HOME_VIEW_CENTER
          : (santaFeature(state, projection).geometry.coordinates as [number, number]);
        if (zoomBeforeCloseUp !== null) {
          const zoom = zoomBeforeCloseUp;
          zoomBeforeCloseUp = null;
          map.jumpTo({ center, pitch: 0, zoom });
          return;
        }
        map.jumpTo({ center, pitch: 0 });
        return;
      }
      const [lon, lat] = santaFeature(state, projection).geometry.coordinates as [number, number];
      if (!started) {
        // The visitor's bearing, tilt and zoom stay (specs/005 FR-006).
        map.jumpTo({ center: [lon, lat] });
        return;
      }
      // Following starts on the globe: tilt (specs/003 FR-007) and close-up (research R8).
      if (map.getZoom() < FOLLOW_MIN_ZOOM_3D) {
        zoomBeforeCloseUp ??= map.getZoom();
        map.jumpTo({ center: [lon, lat], pitch: FOLLOW_PITCH_3D, zoom: FOLLOW_MIN_ZOOM_3D });
        return;
      }
      map.jumpTo({ center: [lon, lat], pitch: FOLLOW_PITCH_3D });
    },
    dispose() {
      for (const [type, listener] of listeners) map.off(type, listener);
      options.interactionTarget.removeEventListener('wheel', onWheel);
    },
  };
}
