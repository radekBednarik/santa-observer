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
  /** The feature is switched on; off forgets everything. */
  enabled: boolean;
  /** The visitor is watching the flight on the globe, where tiles open by themselves. */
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
  /** The visitor closed a landmark's tile, or (null) something else of theirs. */
  closedByVisitor(landmark: string | null): void;
}

export function createLandmarkTour(): LandmarkTour {
  let elapsedMs = 0;
  let waitUntil = 0;
  let lastMs: number | null = null;
  let turn = 0;
  /** The visitor closed something since the last step: pause. */
  let pause = false;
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
    return id;
  };

  return {
    closedByVisitor(landmark) {
      if (landmark !== null) closed.add(landmark);
      pause = true;
    },
    step({ nowMs, enabled, active, hold, inView, open }) {
      const passedMs = lastMs === null ? 0 : nowMs - lastMs;
      lastMs = nowMs;
      const auto = open.landmark !== null && open.origin === 'auto';

      if (!enabled) {
        shown.clear();
        closed.clear();
        pause = false;
        waitUntil = 0;
      }
      // The histories stay: what left the view meanwhile is forgotten by the next active step.
      if (!enabled || !active) return auto ? null : undefined;
      if (pause) {
        pause = false;
        waitUntil = nowMs + PAUSE_MS;
      }
      if (hold === 'blocked') {
        waitUntil += passedMs;
        return undefined;
      }

      const visible = new Set(inView.map((l) => l.id));
      for (const id of shown.keys()) if (!visible.has(id)) shown.delete(id);
      for (const id of closed) if (!visible.has(id)) closed.delete(id);

      if (open.other || (open.landmark !== null && !auto)) return undefined;

      if (auto && open.landmark !== null) {
        const current = open.landmark;
        if (hold === 'none') elapsedMs += passedMs;
        const fit = inView.find((l) => l.id === current)?.fit;
        if (fit === 'good' || fit === 'edge') {
          if (elapsedMs < TILE_MS || hold !== 'none') return undefined;
          const id = next(inView, current);
          return id === undefined ? undefined : show(id);
        }
        const id = next(inView, current);
        return id === undefined ? null : show(id);
      }

      if (nowMs < waitUntil) return undefined;
      const id = next(inView, null);
      return id === undefined ? undefined : show(id);
    },
  };
}
