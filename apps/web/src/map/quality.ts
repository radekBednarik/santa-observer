// Rendering quality (T074, SC-004): 'low' draws the travelled path with coarser steps, turns the
// globe's atmosphere off and caps the pixel ratio. It applies while the visitor prefers reduced
// motion, or once frames have been consistently slow for a whole measuring window. That verdict is
// one-way while the page stays visible, so it never flaps; a return to the page (after it was
// hidden) judges afresh, after a new warm-up, so a tab switch never leaves the animations frozen.
//
// A window is judged on its median frame interval, not its average rate: a single stall (garbage
// collection, a tile burst, a quick app switch) cannot drag a healthy device down, while frames
// that are slow most of the time are caught even with occasional long gaps.
export type Quality = 'high' | 'low';

declare global {
  interface Window {
    /**
     * Set by the e2e suite only: replaces `minFps`. 0 never judges frames slow, so that what the
     * suite tests does not depend on how fast its machine draws in software.
     */
    __SANTA_MIN_FPS__?: number;
  }
}

export interface QualityMonitor {
  readonly quality: Quality;
  /** Call once per animation frame with a monotonic time in ms. */
  frame(nowMs: number): void;
  /** The page was hidden: time until the next frame is not measured. */
  pause(): void;
  /** The page is visible again: withdraw a slow-frame verdict and judge afresh after a warm-up. */
  resume(): void;
  setReducedMotion(reduced: boolean): void;
  subscribe(listener: (quality: Quality) => void): () => void;
}

export function createQualityMonitor(options: {
  reducedMotion: boolean;
  /** Length of one measuring window. */
  windowMs?: number;
  /** A window whose median frame interval is longer than 1000 / minFps switches to low. */
  minFps?: number | undefined;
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
  // is one-way while visible and must not be decided by loading jank (nor by the catch-up
  // after a return to the page, see resume).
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
    resume() {
      // A return is judged like a page load (specs/009): the catch-up after it (camera jump, new
      // tiles) is warm-up, and a verdict from before the page was hidden no longer holds.
      update(() => {
        slow = false;
      });
      warmedUp = false;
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
