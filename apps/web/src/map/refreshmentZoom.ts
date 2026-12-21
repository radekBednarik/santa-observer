// The closer look during a refreshment (specs/016 FR-021 to FR-023, research R8) or a funny
// encounter (specs/024 FR-013): while following on the globe, ease two zoom levels in when one
// starts and back when it ends, stepped
// per frame like the chase bearing (an easeTo would be cut by the follow jumpTo). Any camera input
// by the visitor ends it for good, without giving the zoom back.
import type { JourneyState } from '@santa/core';

/** Something worth a closer look: a refreshment or an encounter, told apart by `key`. */
export interface CloseUp {
  key: string;
  endUtc: number;
}

/** The close-up of a journey state: its refreshment, else its encounter (they never overlap). */
export function closeUpOf(state: Pick<JourneyState, 'refreshment' | 'encounter'>): CloseUp | null {
  const r = state.refreshment.current;
  if (r) return { key: `r${String(r.index)}`, endUtc: r.endUtc };
  const e = state.encounter.current;
  return e ? { key: `e${String(e.index)}`, endUtc: e.endUtc } : null;
}

export const ZOOM_IN_LEVELS = 2;
/** About two seconds for two levels (FR-021). */
export const ZOOM_LEVELS_PER_S = 1;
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

export interface RefreshmentZoom {
  /** The zoom to show this frame, or null to leave the zoom alone. */
  step(frame: ZoomFrame): number | null;
  /** The visitor moved the camera. */
  cancel(): void;
}

export function createRefreshmentZoom(): RefreshmentZoom {
  /** Zooming in for (or holding) close-up `key`. */
  let zoomIn: { key: string; base: number; target: number } | null = null;
  let zoomBack: number | null = null;
  /** Close-ups that may not zoom again: already zoomed, or the visitor took over. */
  let done = new Set<string>();

  const toward = (from: number, to: number, dtMs: number) => {
    const max = (ZOOM_LEVELS_PER_S * dtMs) / 1000;
    return Math.abs(to - from) <= max ? to : from + Math.sign(to - from) * max;
  };

  return {
    step(frame) {
      if (!frame.active) {
        zoomIn = null;
        zoomBack = null;
        return null;
      }
      const { current } = frame;
      if (zoomIn && current?.key !== zoomIn.key) {
        zoomBack = zoomIn.base;
        zoomIn = null;
      }
      if (
        !zoomIn &&
        current &&
        !done.has(current.key) &&
        !frame.reduced &&
        current.endUtc - frame.nowUtc >= MIN_REMAINING_MS
      ) {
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
    },
    cancel() {
      if (zoomIn) done = new Set([...done, zoomIn.key]);
      zoomIn = null;
      zoomBack = null;
    },
  };
}
