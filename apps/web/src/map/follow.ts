// Follow Santa (FR-012): while on, keep Santa centred. In 2D panning turns it off and zooming keeps
// it on (specs/026); on the globe the visitor may turn, tilt and zoom while following (specs/005).
import type { Bringer, JourneyState } from '@santa/core';
import { bearingDiff, CHASE_BREAK_DEG, stepBearing, stepToward } from './camera.ts';
import { santaFeature, type Projection } from './layers.ts';
import { closeUpOf, createCloseUp } from './closeUp.ts';
import { closeUpCenter, closeUpSizePx, type CloseUpView } from './closeUpScene.ts';

/**
 * Camera events that can come from the user. MapLibre sets `originalEvent` only for those, so our
 * own jumpTo calls are ignored. `movestart` covers keyboard zooming (easeTo with a keydown).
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
/** Tilt rate of the compass reset (degrees per second). */
const RESET_PITCH_DEG_PER_S = 60;
/** Frame time assumed for the first frame, before there is a previous one. */
const FIRST_FRAME_MS = 16;
/** Longest frame time used for stepping. */
const MAX_FRAME_MS = 100;

/** Follow frames without a movement frame after which no camera animation can be running. */
const IDLE_FRAMES = 2;

interface MapPoint {
  lng: number;
  lat: number;
  /** A new point (MapLibre needs a real LngLat back, and is only loaded lazily). */
  wrap(): MapPoint;
}

/** MapLibre's hook on every camera frame of a gesture or animation: what it returns is drawn. */
export type CameraTransform = (next: {
  center: MapPoint;
  zoom: number;
  bearing: number;
  pitch: number;
}) => { center?: MapPoint };

type Camera = Pick<Parameters<CameraTransform>[0], 'zoom' | 'bearing' | 'pitch'>;

export interface FollowMap {
  setTransformCameraUpdate(transform: CameraTransform | null): unknown;
  getZoom(): number;
  getBearing(): number;
  getPitch(): number;
  /** Closest zoom allowed (the refreshment close-up is capped by it, specs/016 FR-021). */
  getMaxZoom?(): number;
  /** The map's canvas: its size decides how large a close-up is drawn (specs/025). */
  getCanvas?(): { clientWidth: number; clientHeight: number };
  /** A camera animation (easeTo) or a MapLibre gesture is running. */
  isMoving(): boolean;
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

/** Where to look while the team is at home on the globe (specs/014). */
export interface HomeView {
  /** Which home: a new one (the gift-bringer switched) is framed from the front again. */
  key: string;
  center: [number, number];
  /** Compass bearing that shows the home from the front. */
  bearing: number;
}

export interface FollowController {
  /**
   * Frame listener: re-centre on Santa while following. `nowUtc` (the state's instant) lets a
   * refreshment's closer look tell how much of it is left (specs/016 FR-023).
   */
  update(state: JourneyState, nowUtc?: number): void;
  /**
   * Compass (specs/005 FR-008): while following on the globe, turn north up and back to the
   * follow tilt over the next frames (an easeTo would be cut by the per-frame jumpTo). Returns
   * false when not following on the globe; the caller then resets the camera itself.
   */
  resetView(): boolean;
  /** The close-up in progress, for the 3D layer to draw the team larger (specs/025). */
  closeUp(): CloseUpView | null;
  dispose(): void;
}

/** Whether a user camera event belongs to a zoom, not a pan, on the 2D map (specs/026 research R3). */
function isZoomInput(type: (typeof USER_CAMERA_EVENTS)[number], original: unknown): boolean {
  const { touches } = original as { touches?: ArrayLike<unknown> };
  switch (type) {
    case 'zoomstart':
    case 'movestart':
      // Every move starts with 'movestart': pans are told by 'dragstart' and the arrow keys (onKey).
      return true;
    case 'dragstart':
      // A pinch also moves the midpoint of the fingers.
      return (touches?.length ?? 0) > 1;
    default:
      return false;
  }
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
  /** Clock for frame times (ms). */
  now?: () => number;
  /** "Behind Santa" is on (specs/005 FR-010). */
  isChasing?: () => boolean;
  /** A deliberate hand turn while chasing: the caller turns "Behind Santa" off (FR-011). */
  onHandTurn?: () => void;
  /**
   * On the globe while he is at home: where the 3D team stands on its floating home island
   * (specs/014), followed instead of the bare home point so the home stays in view when zoomed in.
   */
  homeTarget?: () => HomeView | null;
  /** The visitor prefers reduced motion: no refreshment close-up (specs/016 FR-023). */
  isReducedMotion?: () => boolean;
  /** Who is watched: the close-up's framing depends on it (specs/025); default Santa. */
  getBringer?: () => Bringer;
  /** How far up the screen a close-up sits, clear of the phone's info sheet (specs/025). */
  raisePx?: () => number;
}): FollowController {
  const { map } = options;
  const now = options.now ?? (() => performance.now());
  let lastFrameMs: number | null = null;
  /** A compass reset in progress. */
  let resetting = false;
  const isChasing = options.isChasing ?? (() => false);
  /** Bearing when the current hand rotation started (MapLibre gestures and the orbit). */
  let handTurnFrom: number | null = null;
  /** The zoom the 3D close-up replaced, given back when following continues in 2D (SC-006). */
  let zoomBeforeCloseUp: number | null = null;
  /** The home framed from the front since following (re)started (specs/014). */
  let framedHome: string | null = null;
  /** Following and projection of the last frame, to tell when following (re)starts on the globe. */
  let wasFollowing = false;
  let lastProjection: Projection | null = null;
  /** The closer look during a refreshment or encounter, on the globe only (specs/016, 024, 025). */
  const closeUp = createCloseUp();
  /** The camera centre that shows the gift-bringer, or during a close-up the whole scene. */
  const aim = (
    position: [number, number],
    headingDeg: number,
    camera: Camera,
  ): [number, number] => {
    const view = closeUp.view();
    const canvas = map.getCanvas?.();
    if (!view || !canvas) return position;
    const viewport = { width: canvas.clientWidth, height: canvas.clientHeight };
    const lengthPx = closeUpSizePx(camera.zoom, viewport, view);
    const raisePx = options.raisePx?.() ?? 0;
    return closeUpCenter({ position, headingDeg, lengthPx, view, raisePx, ...camera });
  };

  /** The centre following wants for a camera, as of the last frame; null before the first. */
  let centreFor: ((camera: Camera) => [number, number]) | null = null;
  /** Frames since MapLibre last drew a frame of a gesture or animation. */
  let idleFrames = 0;
  /** Our own jumpTo is running: its frame is no gesture's. */
  let jumping = false;
  const jumpTo = (camera: Parameters<FollowMap['jumpTo']>[0]) => {
    jumping = true;
    try {
      map.jumpTo(camera);
    } finally {
      jumping = false;
    }
  };
  // Every frame of a zoom (wheel, pinch, keys, double-click) stays on whoever is followed, wherever
  // the pointer is and however far they fly meanwhile (specs/026 FR-001, FR-002).
  map.setTransformCameraUpdate((next) => {
    if (!jumping) idleFrames = 0;
    if (!centreFor || !options.isFollowing()) return {};
    const [lng, lat] = centreFor(next);
    const center = next.center.wrap();
    center.lng = lng;
    center.lat = lat;
    return { center };
  });

  // 2D: panning hands the camera to the visitor (specs/001 FR-012), zooming does not (specs/026).
  // On the globe the visitor steers the camera while following (specs/005 FR-004); only a user zoom
  // takes over the zoom, so the close-up is not given back afterwards.
  const onUserInput = (zoomed: boolean, letsGo: boolean) => {
    // An animation may start now and must get its first frame before we may move the camera.
    idleFrames = 0;
    // Any camera input ends the automatic zoom for good (specs/016 FR-022).
    closeUp.cancel();
    if (options.projection() === 'globe') {
      if (zoomed) zoomBeforeCloseUp = null;
      // The visitor's gesture wins over a compass reset in progress.
      resetting = false;
      return;
    }
    if (letsGo && options.isFollowing()) options.stopFollowing();
    // The visitor now owns the zoom.
    zoomBeforeCloseUp = null;
  };
  const listeners = USER_CAMERA_EVENTS.map((type) => {
    const listener = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent === undefined) return;
      onUserInput(type === 'zoomstart', !isZoomInput(type, event.originalEvent));
    };
    map.on(type, listener);
    return [type, listener] as const;
  });
  const onWheel = () => {
    onUserInput(true, false);
  };
  options.interactionTarget.addEventListener('wheel', onWheel);
  // An arrow key pans the 2D map: let go before MapLibre handles it (capture). With reduced motion it
  // draws the whole pan before 'movestart', and the centre lock would swallow it.
  const onKey = (event: Event) => {
    const { key, shiftKey, ctrlKey, altKey, metaKey } = event as KeyboardEvent;
    if (!key.startsWith('Arrow') || shiftKey || ctrlKey || altKey || metaKey) return;
    if (options.projection() !== 'globe') onUserInput(false, true);
  };
  options.interactionTarget.addEventListener('keydown', onKey, { capture: true });
  // Hand turns end "Behind Santa" once they add up to a deliberate turn (FR-011). Our own jumpTo
  // calls carry no originalEvent, so the chase turning never counts.
  const onRotateStart = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent !== undefined) handTurnFrom = map.getBearing();
  };
  const onRotate = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent === undefined || !isChasing()) return;
    handTurnFrom ??= map.getBearing();
    if (Math.abs(bearingDiff(handTurnFrom, map.getBearing())) >= CHASE_BREAK_DEG) {
      handTurnFrom = null;
      options.onHandTurn?.();
    }
  };
  map.on('rotatestart', onRotateStart);
  map.on('rotate', onRotate);

  return {
    resetView() {
      if (!options.isFollowing() || options.projection() !== 'globe') return false;
      resetting = true;
      return true;
    },
    closeUp: () => closeUp.view(),
    update(state, nowUtc) {
      const frameMs = now();
      // Capped, so the chase view and the compass reset never jump after a long gap (a hidden
      // tab stops frames) (FR-010).
      const dt =
        lastFrameMs === null ? FIRST_FRAME_MS : Math.min(MAX_FRAME_MS, frameMs - lastFrameMs);
      lastFrameMs = frameMs;
      const following = options.isFollowing();
      const projection = options.projection();
      const started = following && (!wasFollowing || lastProjection !== projection);
      wasFollowing = following;
      lastProjection = projection;
      if (started) framedHome = null;
      if (following && projection !== 'globe') {
        // The 2D map gets the zoom from before the close-up back.
        zoomBeforeCloseUp ??= closeUp.releaseZoom();
      }
      if (!following || projection !== 'globe') {
        // Not following on the globe: the close-up eases out, and there is no zoom to give back.
        closeUp.step({
          active: false,
          reduced: false,
          current: null,
          nowUtc: 0,
          zoom: map.getZoom(),
          maxZoom: 0,
          dtMs: dt,
        });
      }
      if (!following) {
        // Turned off (button or gesture): the visitor owns the zoom from here on.
        zoomBeforeCloseUp = null;
        resetting = false;
        centreFor = null;
        return;
      }
      const moving = map.isMoving();
      idleFrames = moving ? idleFrames + 1 : 0;
      /**
       * Mid-gesture frames are kept on target by the transform above, and a jumpTo would cut a running
       * ease (keyboard +/-, Shift + arrows, double-click zoom). Without such frames (fingers held
       * still, the wheel's wait for more) nothing is easing: catch up here.
       */
      const duringGesture = (center: [number, number]) => {
        if (idleFrames >= IDLE_FRAMES) jumpTo({ center });
      };
      const atHome = state.phase === 'pre-departure' || state.phase === 'returned';
      if (projection === 'mercator') {
        resetting = false;
        // 2D stays flat (specs/003 FR-007).
        const center = atHome
          ? HOME_VIEW_CENTER
          : (santaFeature(state, projection).geometry.coordinates as [number, number]);
        centreFor = () => center;
        if (!started && moving) {
          duringGesture(center);
          return;
        }
        if (zoomBeforeCloseUp !== null) {
          const zoom = zoomBeforeCloseUp;
          zoomBeforeCloseUp = null;
          jumpTo({ center, pitch: 0, zoom });
          return;
        }
        jumpTo({ center, pitch: 0 });
        return;
      }
      const home = atHome ? (options.homeTarget?.() ?? null) : null;
      const position =
        home?.center ?? (santaFeature(state, projection).geometry.coordinates as [number, number]);
      const centre = (camera: Camera) =>
        atHome ? position : aim(position, state.headingDeg, camera);
      centreFor = centre;
      // Look at the home from the front once, as soon as it is known after following starts
      // (the 3D home may arrive a few frames later); the visitor may turn away afterwards.
      const homeBearing = home && framedHome !== home.key ? { bearing: home.bearing } : {};
      if (home) framedHome = home.key;
      if (!started) {
        // Also while a gesture runs below: the drawn size follows the visitor's zooming.
        const zoom = closeUp.step({
          active: !atHome,
          reduced: options.isReducedMotion?.() ?? false,
          current: closeUpOf(state, options.getBringer?.() ?? 'santa'),
          nowUtc: nowUtc ?? Number.NaN,
          zoom: map.getZoom(),
          maxZoom: map.getMaxZoom?.() ?? Number.POSITIVE_INFINITY,
          dtMs: dt,
        });
        if (moving) {
          duringGesture(
            centre({ zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }),
          );
          return;
        }
        if (resetting) {
          const bearing = stepBearing(map.getBearing(), 0, dt);
          const pitch = stepToward(map.getPitch(), FOLLOW_PITCH_3D, dt, RESET_PITCH_DEG_PER_S);
          resetting = Math.abs(bearingDiff(bearing, 0)) > 1e-6 || pitch !== FOLLOW_PITCH_3D;
          const center = centre({ zoom: map.getZoom(), bearing, pitch });
          jumpTo({ center, bearing, pitch });
          return;
        }
        const zoomed = zoom === null ? {} : { zoom };
        const camera = {
          zoom: zoom ?? map.getZoom(),
          bearing: map.getBearing(),
          pitch: map.getPitch(),
        };
        if (isChasing() && !atHome) {
          // Behind Santa: his direction of travel up the screen, turned a little each frame.
          const bearing = stepBearing(map.getBearing(), state.headingDeg, dt);
          const center = centre({ ...camera, bearing });
          jumpTo({ center, bearing, ...zoomed });
          return;
        }
        // The visitor's bearing, tilt and zoom stay (specs/005 FR-006); at the North Pole the
        // chase view keeps its last direction (no heading to follow).
        const center = centre(camera);
        jumpTo({ center, ...homeBearing, ...zoomed });
        return;
      }
      // Following starts on the globe: tilt (specs/003 FR-007) and close-up (research R8).
      if (map.getZoom() < FOLLOW_MIN_ZOOM_3D) {
        zoomBeforeCloseUp ??= map.getZoom();
        jumpTo({
          center: position,
          pitch: FOLLOW_PITCH_3D,
          zoom: FOLLOW_MIN_ZOOM_3D,
          ...homeBearing,
        });
        return;
      }
      jumpTo({ center: position, pitch: FOLLOW_PITCH_3D, ...homeBearing });
    },
    dispose() {
      map.setTransformCameraUpdate(null);
      for (const [type, listener] of listeners) map.off(type, listener);
      options.interactionTarget.removeEventListener('wheel', onWheel);
      options.interactionTarget.removeEventListener('keydown', onKey, { capture: true });
      map.off('rotatestart', onRotateStart);
      map.off('rotate', onRotate);
    },
  };
}
