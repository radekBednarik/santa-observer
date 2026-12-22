// The closer look during a refreshment (specs/016 FR-021 to FR-023) or a funny encounter (specs/024
// FR-013), reworked in specs/025: while following on the globe, ease one zoom level in and enlarge
// the gift-bringer when one starts, and go back when it ends, stepped per frame like the chase
// bearing (an easeTo would be cut by the follow jumpTo). Any camera input by the visitor ends the
// automatic zoom for good, without giving the zoom back; the enlarged gift-bringer stays.
import type { Bringer, JourneyState } from '@santa/core';
import type { CloseUpSceneId, CloseUpView } from './closeUpScene.ts';

/** Something worth a closer look: a refreshment or an encounter, told apart by `key`. */
export interface CloseUp {
  key: string;
  endUtc: number;
  scene: CloseUpSceneId;
}

/** The close-up of a journey state: its refreshment, else its encounter (they never overlap). */
export function closeUpOf(
  state: Pick<JourneyState, 'refreshment' | 'encounter'>,
  bringer: Bringer,
): CloseUp | null {
  const of = (letter: string, current: { index: number; endUtc: number }) => ({
    key: `${bringer}:${letter}${String(current.index)}`,
    endUtc: current.endUtc,
  });
  const r = state.refreshment.current;
  if (r) return { ...of('r', r), scene: { kind: r.kind, bringer } };
  const e = state.encounter.current;
  return e ? { ...of('e', e), scene: { kind: e.kind, bringer } } : null;
}

export const ZOOM_IN_LEVELS = 1;
/** Zoom and size both take two seconds (specs/025 FR-005). */
const EASE_S = 2;
export const ZOOM_LEVELS_PER_S = ZOOM_IN_LEVELS / EASE_S;
/** No closer look for a refreshment this close to its end (FR-023). */
export const MIN_REMAINING_MS = 15_000;

export interface ZoomFrame {
  /** Following on the globe. */
  active: boolean;
  reduced: boolean;
  current: CloseUp | null;
  nowUtc: number;
  zoom: number;
  maxZoom: number;
  dtMs: number;
}

export interface CloseUpController {
  /** The zoom to show this frame, or null to leave the zoom alone. */
  step(frame: ZoomFrame): number | null;
  /** The visitor moved the camera. */
  cancel(): void;
  /**
   * Leaving the globe: hands over the zoom to give back (once), or null when there is none or the
   * visitor took over the camera.
   */
  releaseZoom(): number | null;
  /** The enlargement of the gift-bringer after the last step; null when there is none. */
  view(): CloseUpView | null;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

export function createCloseUp(): CloseUpController {
  /** Zooming in for (or holding) close-up `key`. */
  let zoomIn: { key: string; base: number; target: number } | null = null;
  let zoomBack: number | null = null;
  /** Close-ups that may not zoom again: already zoomed, or the visitor took over. */
  let done = new Set<string>();
  /** The event the gift-bringer is enlarged for, kept until they are back to the usual size. */
  let enlarged: CloseUp | null = null;
  /** How far the enlargement is, 0..1, before easing. */
  let progress = 0;
  /** The zoom when the visitor took the camera; null while the zoom is ours. */
  let handFrom: number | null = null;
  let lastZoom = 0;

  const toward = (from: number, to: number, dtMs: number) => {
    const max = (ZOOM_LEVELS_PER_S * dtMs) / 1000;
    return Math.abs(to - from) <= max ? to : from + Math.sign(to - from) * max;
  };

  /** An event that may start a close-up now. */
  const startable = ({ active, reduced, current, nowUtc }: ZoomFrame) =>
    active && !reduced && current !== null && current.endUtc - nowUtc >= MIN_REMAINING_MS;

  const stepEnlargement = (frame: ZoomFrame) => {
    if (!enlarged && frame.current && startable(frame)) {
      enlarged = frame.current;
      handFrom = null;
    }
    if (!enlarged) return;
    const wanted = frame.active && !frame.reduced && frame.current?.key === enlarged.key;
    const step = frame.dtMs / 1000 / EASE_S;
    progress = Math.min(1, Math.max(0, progress + (wanted ? step : -step)));
    // Float dust from the added steps must not keep a finished close-up alive.
    if (!wanted && progress < 1e-9) {
      enlarged = null;
      progress = 0;
    }
  };

  const stepZoom = (frame: ZoomFrame): number | null => {
    if (!frame.active) {
      zoomIn = null;
      zoomBack = null;
      return null;
    }
    const { current } = frame;
    if (zoomIn && (frame.reduced || current?.key !== zoomIn.key)) {
      zoomBack = zoomIn.base;
      zoomIn = null;
    }
    if (!zoomIn && current && !done.has(current.key) && startable(frame)) {
      done = new Set([...done, current.key]);
      const base = zoomBack ?? frame.zoom;
      zoomBack = null;
      zoomIn = {
        key: current.key,
        base,
        target: Math.min(frame.maxZoom, base + ZOOM_IN_LEVELS),
      };
    }
    const target = zoomIn?.target ?? zoomBack;
    if (target === null) return null;
    if (Math.abs(frame.zoom - target) < 1e-9) {
      if (!zoomIn) zoomBack = null;
      return null;
    }
    return toward(frame.zoom, target, frame.dtMs);
  };

  return {
    step(frame) {
      stepEnlargement(frame);
      const zoom = stepZoom(frame);
      lastZoom = zoom ?? frame.zoom;
      return zoom;
    },
    cancel() {
      if (zoomIn) done = new Set([...done, zoomIn.key]);
      if (enlarged) handFrom ??= lastZoom;
      zoomIn = null;
      zoomBack = null;
    },
    releaseZoom() {
      const zoom = zoomIn?.base ?? zoomBack;
      zoomIn = null;
      zoomBack = null;
      return zoom;
    },
    view() {
      if (!enlarged || progress <= 0) return null;
      return {
        scene: enlarged.scene,
        amount: smoothstep(progress),
        handZoom: handFrom === null ? 0 : lastZoom - handFrom,
      };
    },
  };
}
