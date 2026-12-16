// Which landmark's tile opens by itself, and when (specs/022 research R1, data-model.md "Tour
// state"). Pure: time, the landmarks in view and what is open are its input.

/** How long a tile stays before the next one's turn. */
export const TILE_MS = 10_000;
/** The pause after the visitor closed something. */
export const PAUSE_MS = 3_000;

/**
 * `good`: well inside the free part of the map, a tile may open. `edge`: still visible, an open
 * tile may stay. `covered`: inside the map but under a panel or button.
 */
export type LandmarkFit = 'good' | 'edge' | 'covered';

export interface LandmarkInView {
  id: string;
  /** From the gift-bringer. */
  distanceKm: number;
  fit: LandmarkFit;
}

export interface TourOpen {
  landmark: string | null;
  /** Who opened the landmark's tile. */
  origin: 'visitor' | 'auto' | 'kept';
  /** A stop, a stand or My location is open. */
  other: boolean;
}

export interface TourInput {
  nowMs: number;
  /** The feature is on and the visitor is watching the flight on the globe. */
  active: boolean;
  /** `reading`: the tile is in use, its time stands still. `blocked`: nothing may change. */
  hold: 'none' | 'reading' | 'blocked';
  /** Landmarks inside the map; those not listed have left the view. */
  inView: readonly LandmarkInView[];
  open: TourOpen;
}

export interface LandmarkTour {
  /** The landmark to open, null to close the automatic tile, undefined to leave things as they are. */
  step(input: TourInput): string | null | undefined;
}

export function createLandmarkTour(): LandmarkTour {
  let elapsedMs = 0;
  let waitUntil = 0;
  let lastMs: number | null = null;
  let turn = 0;
  /** What was open at the last step: a landmark's id, something else, or nothing. */
  let wasOpen: { landmark: string | null } | null = null;
  /** The turn each landmark was last shown in, since it came into view. */
  const shown = new Map<string, number>();
  /** Closed by the visitor since they came into view. */
  const closed = new Set<string>();

  const next = (inView: readonly LandmarkInView[], current: string | null) => {
    const turnOf = (id: string) => shown.get(id) ?? -1;
    return inView
      .filter((l) => l.fit === 'good' && l.id !== current && !closed.has(l.id))
      .sort((a, b) => turnOf(a.id) - turnOf(b.id) || a.distanceKm - b.distanceKm)[0]?.id;
  };
  const show = (id: string) => {
    shown.set(id, turn++);
    elapsedMs = 0;
    wasOpen = { landmark: id };
    return id;
  };

  return {
    step({ nowMs, active, hold, inView, open }) {
      const passedMs = lastMs === null ? 0 : nowMs - lastMs;
      lastMs = nowMs;
      const auto = open.landmark !== null && open.origin === 'auto';

      if (!active) {
        shown.clear();
        closed.clear();
        waitUntil = 0;
        wasOpen = null;
        return auto ? null : undefined;
      }
      if (hold === 'blocked') {
        waitUntil += passedMs;
        return undefined;
      }

      const visible = new Set(inView.map((l) => l.id));
      for (const id of shown.keys()) if (!visible.has(id)) shown.delete(id);
      for (const id of closed) if (!visible.has(id)) closed.delete(id);

      if (open.other || (open.landmark !== null && !auto)) {
        wasOpen = { landmark: open.landmark };
        return undefined;
      }

      if (auto && open.landmark !== null) {
        const current = open.landmark;
        wasOpen = { landmark: current };
        if (hold === 'none') elapsedMs += passedMs;
        const fit = inView.find((l) => l.id === current)?.fit;
        if (fit === 'good' || fit === 'edge') {
          if (elapsedMs < TILE_MS || hold !== 'none') return undefined;
          const id = next(inView, current);
          return id === undefined ? undefined : show(id);
        }
        const id = next(inView, current);
        if (id !== undefined) return show(id);
        wasOpen = null;
        return null;
      }

      // Nothing is open. If something was, the visitor closed it.
      if (wasOpen) {
        if (wasOpen.landmark !== null && visible.has(wasOpen.landmark))
          closed.add(wasOpen.landmark);
        wasOpen = null;
        waitUntil = nowMs + PAUSE_MS;
      }
      if (nowMs < waitUntil) return undefined;
      const id = next(inView, null);
      return id === undefined ? undefined : show(id);
    },
  };
}
