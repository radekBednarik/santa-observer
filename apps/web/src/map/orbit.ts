// Orbit around Santa while following on the globe (specs/005 FR-003, FR-005, research R2, R4):
// a left-mouse or one-finger drag, and the plain arrow keys, turn and tilt the camera instead of
// panning. MapLibre's own rotate/pitch handlers only take the right button or Ctrl + left, so
// this small handler covers the rest; Santa stays centred because the follow controller
// re-centres every frame.
import { CHASE_BREAK_DEG } from './camera.ts';

/** Degrees per pixel: MapLibre's pitch speed, and a bearing speed between its rotate speeds. */
const BEARING_DEG_PER_PX = 0.5;
const PITCH_DEG_PER_PX = -0.5;
/** MapLibre's keyboard steps. */
const KEY_BEARING_STEP = 15;
const KEY_PITCH_STEP = 10;
/** Movement (px) before a press becomes a drag, so a tap still clicks a stop. */
const CLICK_TOLERANCE_PX = 3;
/** A press this soon and this close after a short tap is MapLibre's tap-then-drag zoom (its
 * MAX_TAP_INTERVAL and MAX_DIST), not an orbit. */
const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_PX = 30;
/** Double-click zoom step and duration (MapLibre's). */
const DBLCLICK_ZOOM_STEP = 1;
const DBLCLICK_ZOOM_MS = 300;

export interface OrbitChange {
  bearing: number;
  pitch: number;
}

/** Camera change for a drag of (dx, dy) pixels: right turns, up tilts towards the horizon. */
export function orbitDelta(dx: number, dy: number): OrbitChange {
  return { bearing: dx * BEARING_DEG_PER_PX, pitch: dy * PITCH_DEG_PER_PX };
}

/** Camera change for an arrow key, or null for any other key. */
export function orbitKey(key: string): OrbitChange | null {
  switch (key) {
    case 'ArrowLeft':
      return { bearing: -KEY_BEARING_STEP, pitch: 0 };
    case 'ArrowRight':
      return { bearing: KEY_BEARING_STEP, pitch: 0 };
    case 'ArrowUp':
      return { bearing: 0, pitch: KEY_PITCH_STEP };
    case 'ArrowDown':
      return { bearing: 0, pitch: -KEY_PITCH_STEP };
    default:
      return null;
  }
}

export interface OrbitMap {
  getBearing(): number;
  getPitch(): number;
  getMaxPitch(): number;
  getZoom(): number;
  /**
   * Used for double-click zoom at the centre, so Santa stays put. `eventData.originalEvent` marks
   * the move as the visitor's, like MapLibre's own gestures.
   */
  easeTo(
    options: { zoom: number; duration: number },
    eventData?: { originalEvent: Event },
  ): unknown;
  jumpTo(
    options: { bearing?: number; pitch?: number },
    eventData?: { originalEvent: Event },
  ): unknown;
}

export interface OrbitHandler {
  /** Re-read `isActive` for things that must be set ahead of input (touch-action). */
  sync(): void;
  dispose(): void;
}

interface PointerLike extends Event {
  pointerId: number;
  pointerType: string;
  button: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  clientX: number;
  clientY: number;
}

export function createOrbitHandler(options: {
  target: HTMLElement;
  map: OrbitMap;
  /** On the globe and following. */
  isActive: () => boolean;
  /** "Behind Santa" is on: small sideways movement is ignored (FR-011). */
  isChasing: () => boolean;
  /** Low quality: no zoom animation. */
  isLowQuality?: () => boolean;
  /** A deliberate hand turn while chasing: the caller turns "Behind Santa" off. */
  onHandTurn: () => void;
}): OrbitHandler {
  const { target, map } = options;
  /** Pointers currently down on the map; more than one belongs to MapLibre's two-finger gestures. */
  const down = new Set<number>();
  /** The last short touch tap (press without a drag): when and where it ended. */
  let lastTap = { end: Number.NEGATIVE_INFINITY, x: 0, y: 0 };
  /** When and where the current touch press started. */
  let pressStart = { time: 0, x: 0, y: 0 };
  /** The second press of a possible double-tap (left to MapLibre's tap-then-drag zoom). */
  let secondTap: { id: number; x: number; y: number; time: number } | null = null;
  /** When the last touch double-tap zoomed, so a dblclick the browser derives from it is ignored. */
  let lastTapZoom = Number.NEGATIVE_INFINITY;
  let drag: {
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moving: boolean;
    /** Sideways turn held back while chasing. */
    pendingTurn: number;
  } | null = null;

  const apply = (event: Event, change: OrbitChange, pendingTurn = 0): number => {
    let bearing = change.bearing;
    let pending = pendingTurn;
    if (options.isChasing()) {
      pending += bearing;
      bearing = 0;
      if (Math.abs(pending) >= CHASE_BREAK_DEG) {
        options.onHandTurn();
        bearing = pending;
        pending = 0;
      }
    }
    const pitch = Math.min(map.getMaxPitch(), Math.max(0, map.getPitch() + change.pitch));
    map.jumpTo({ bearing: map.getBearing() + bearing, pitch }, { originalEvent: event });
    return pending;
  };

  const end = () => {
    if (drag?.moving && target.hasPointerCapture(drag.id)) target.releasePointerCapture(drag.id);
    drag = null;
  };

  const onDown = (event: Event) => {
    const e = event as PointerLike;
    down.add(e.pointerId);
    if (down.size > 1) {
      // Two fingers: MapLibre's pinch and twist, never a tap or an orbit.
      secondTap = null;
      lastTap = { end: Number.NEGATIVE_INFINITY, x: 0, y: 0 };
      end();
      return;
    }
    if (!options.isActive()) return;
    // Right/Ctrl-drag rotate and Shift-drag box zoom stay MapLibre's.
    if (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return;
    if (e.shiftKey) return;
    if (e.pointerType === 'touch') {
      pressStart = { time: e.timeStamp, x: e.clientX, y: e.clientY };
      const soon = e.timeStamp - lastTap.end < DOUBLE_TAP_MS;
      const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) <= DOUBLE_TAP_PX;
      if (soon && near) {
        secondTap = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
        return;
      }
    }
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moving: false,
      pendingTurn: 0,
    };
  };

  const onMove = (event: Event) => {
    const e = event as PointerLike;
    // The second press moved: MapLibre's tap-then-drag zoom, not a double-tap, even if it returns.
    if (
      secondTap?.id === e.pointerId &&
      Math.hypot(e.clientX - secondTap.x, e.clientY - secondTap.y) > DOUBLE_TAP_PX
    ) {
      secondTap = null;
      lastTap = { end: Number.NEGATIVE_INFINITY, x: 0, y: 0 };
    }
    if (drag?.id !== e.pointerId) return;
    if (!options.isActive()) {
      end();
      return;
    }
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <= CLICK_TOLERANCE_PX) {
        return;
      }
      drag.moving = true;
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Not an active pointer (e.g. a synthetic event): the drag still works without capture.
      }
    }
    const change = orbitDelta(e.clientX - drag.lastX, e.clientY - drag.lastY);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.pendingTurn = apply(event, change, drag.pendingTurn);
  };

  const zoomAtCentre = (step: number, originalEvent: Event) => {
    const duration = options.isLowQuality?.() ? 0 : DBLCLICK_ZOOM_MS;
    map.easeTo({ zoom: map.getZoom() + step, duration }, { originalEvent });
  };

  const onUp = (event: Event) => {
    const e = event as PointerLike;
    down.delete(e.pointerId);
    if (secondTap?.id === e.pointerId) {
      // A double-tap (no drag): MapLibre's tap zoom is off while following (it belongs to
      // doubleClickZoom), so zoom in at the centre here.
      const still = Math.hypot(e.clientX - secondTap.x, e.clientY - secondTap.y) <= DOUBLE_TAP_PX;
      // A short tap, like MapLibre's tap zoom; a cancelled press is no tap.
      const short = e.timeStamp - secondTap.time < DOUBLE_TAP_MS;
      const tap = still && short && event.type !== 'pointercancel';
      secondTap = null;
      lastTap = { end: Number.NEGATIVE_INFINITY, x: 0, y: 0 };
      if (tap && options.isActive()) {
        lastTapZoom = e.timeStamp;
        zoomAtCentre(DBLCLICK_ZOOM_STEP, event);
      }
      return;
    }
    if (drag?.id !== e.pointerId) return;
    if (
      !drag.moving &&
      e.pointerType === 'touch' &&
      event.type !== 'pointercancel' &&
      e.timeStamp - pressStart.time < DOUBLE_TAP_MS
    ) {
      lastTap = { end: e.timeStamp, x: e.clientX, y: e.clientY };
    }
    end();
  };

  const onKey = (event: KeyboardEvent) => {
    if (!options.isActive()) return;
    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const change = orbitKey(event.key);
    if (!change) return;
    // Captured on the element MapLibre's keyboard handler listens on, so it never pans.
    event.preventDefault();
    event.stopImmediatePropagation();
    apply(event, change);
  };

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  // Releases can happen outside the map (no capture before the drag starts): listen on the document.
  const doc = target.ownerDocument;
  doc.addEventListener('pointerup', onUp, { capture: true });
  doc.addEventListener('pointercancel', onUp, { capture: true });
  target.addEventListener('keydown', onKey, { capture: true });
  // MapLibre's double-click zoom (off while following, see cameraControls.ts) zooms at the
  // pointer, which would slide Santa away and snap him back: zoom at the centre instead.
  const onDblClick = (event: MouseEvent) => {
    if (!options.isActive()) return;
    event.preventDefault();
    // Touch double-taps are handled in onUp; browsers may also send a dblclick for them.
    if (event.timeStamp - lastTapZoom < DOUBLE_TAP_MS) return;
    zoomAtCentre(event.shiftKey ? -DBLCLICK_ZOOM_STEP : DBLCLICK_ZOOM_STEP, event);
  };
  target.addEventListener('dblclick', onDblClick);

  return {
    sync() {
      // With pan off, MapLibre leaves one-finger touch to the browser (touch-action pan-x pan-y),
      // which would cancel the drag; the orbit needs every touch.
      target.style.touchAction = options.isActive() ? 'none' : '';
      if (!options.isActive()) end();
    },
    dispose() {
      end();
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerup', onUp, { capture: true });
      doc.removeEventListener('pointercancel', onUp, { capture: true });
      target.removeEventListener('keydown', onKey, { capture: true });
      target.removeEventListener('dblclick', onDblClick);
      target.style.touchAction = '';
    },
  };
}
