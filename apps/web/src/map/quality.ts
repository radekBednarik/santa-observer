// Rendering quality (T074, SC-004): 'low' draws the travelled path with coarser steps, turns the
// globe's atmosphere off and caps the pixel ratio. It applies while the visitor prefers reduced
// motion, or for good once frames have been consistently slow for a whole measuring window
// (one-way, so it never flaps).
//
// A window is judged on its median frame interval, not its average rate: a single stall (garbage
// collection, a tile burst, a quick app switch) cannot drag a healthy device down, while frames
// that are slow most of the time are caught even with occasional long gaps.
export type Quality = 'high' | 'low';

export interface QualityMonitor {
  readonly quality: Quality;
  /** Call once per animation frame with a monotonic time in ms. */
  frame(nowMs: number): void;
  /** The page was hidden: time until the next frame is not measured. */
  pause(): void;
  setReducedMotion(reduced: boolean): void;
  subscribe(listener: (quality: Quality) => void): () => void;
}

export function createQualityMonitor(options: {
  reducedMotion: boolean;
  /** Length of one measuring window. */
  windowMs?: number;
  /** A window whose median frame interval is longer than 1000 / minFps switches to low. */
  minFps?: number;
  /** A longer gap between frames (frozen tab, sleep) restarts the window instead of counting. */
  maxGapMs?: number;
}): QualityMonitor {
  const windowMs = options.windowMs ?? 5000;
  const minFps = options.minFps ?? 24;
  const maxGapMs = options.maxGapMs ?? 5000;
  let reducedMotion = options.reducedMotion;
  let slow = false;
  let windowStart: number | undefined;
  let lastFrame: number | undefined;
  let intervals: number[] = [];
  // The first full window covers map start-up (tiles, symbols), so it is not judged: the switch
  // is one-way and must not be decided by loading jank.
  let warmedUp = false;
  const listeners = new Set<(quality: Quality) => void>();

  const current = (): Quality => (reducedMotion || slow ? 'low' : 'high');
  const update = (change: () => void) => {
    const before = current();
    change();
    const after = current();
    if (after !== before) for (const listener of listeners) listener(after);
  };
  const restart = (nowMs: number | undefined) => {
    windowStart = nowMs;
    lastFrame = nowMs;
    intervals = [];
  };
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    // Lower median: a window closed by one long stall (two intervals) is judged by the short one.
    return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
  };

  return {
    get quality() {
      return current();
    },
    frame(nowMs) {
      if (slow) return;
      if (windowStart === undefined || lastFrame === undefined || nowMs - lastFrame > maxGapMs) {
        restart(nowMs);
        return;
      }
      intervals.push(nowMs - lastFrame);
      lastFrame = nowMs;
      if (nowMs - windowStart < windowMs) return;
      if (!warmedUp) {
        warmedUp = true;
      } else if (median(intervals) > 1000 / minFps) {
        update(() => {
          slow = true;
        });
      }
      restart(nowMs);
    },
    pause() {
      restart(undefined);
    },
    setReducedMotion(reduced) {
      update(() => {
        reducedMotion = reduced;
      });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
