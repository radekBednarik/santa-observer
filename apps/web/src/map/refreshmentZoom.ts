// The closer look during a refreshment (specs/016 FR-021 to FR-023, research R8): while following
// on the globe, ease two zoom levels in when a refreshment starts and back when it ends, stepped
// per frame like the chase bearing (an easeTo would be cut by the follow jumpTo). Any camera input
// by the visitor ends it for good, without giving the zoom back.
import type { CurrentRefreshment } from '@santa/core';

export const ZOOM_IN_LEVELS = 2;
/** About two seconds for two levels (FR-021). */
export const ZOOM_LEVELS_PER_S = 1;
/** No closer look for a refreshment this close to its end (FR-023). */
export const MIN_REMAINING_MS = 15_000;

export interface ZoomFrame {
  /** Following on the globe. */
  active: boolean;
  reduced: boolean;
  current: CurrentRefreshment | null;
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
  /** Zooming in for (or holding) refreshment `index`. */
  let zoomIn: { index: number; base: number; target: number } | null = null;
  let zoomBack: number | null = null;
  /** Refreshments that may not zoom again: already zoomed, or the visitor took over. */
  let done = new Set<number>();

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
      if (zoomIn && current?.index !== zoomIn.index) {
        zoomBack = zoomIn.base;
        zoomIn = null;
      }
      if (
        !zoomIn &&
        current &&
        !done.has(current.index) &&
        !frame.reduced &&
        current.endUtc - frame.nowUtc >= MIN_REMAINING_MS
      ) {
        done = new Set([...done, current.index]);
        const base = zoomBack ?? frame.zoom;
        zoomBack = null;
        zoomIn = {
          index: current.index,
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
      if (zoomIn) done = new Set([...done, zoomIn.index]);
      zoomIn = null;
      zoomBack = null;
    },
  };
}
