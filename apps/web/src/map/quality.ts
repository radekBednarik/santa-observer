// Rendering quality (T074, SC-004): 'low' draws the travelled path with coarser steps and turns the
// globe's atmosphere off. It applies while the visitor prefers reduced motion, or for good once
// the frame rate has stayed low for a whole measuring window (one-way, so it never flaps).
export type Quality = 'high' | 'low';

export interface QualityMonitor {
  readonly quality: Quality;
  /** Call once per animation frame with a monotonic time in ms. */
  frame(nowMs: number): void;
  setReducedMotion(reduced: boolean): void;
  subscribe(listener: (quality: Quality) => void): () => void;
}

export function createQualityMonitor(options: {
  reducedMotion: boolean;
  /** Length of one measuring window. */
  windowMs?: number;
  /** A window averaging fewer frames per second than this switches to low quality. */
  minFps?: number;
  /**
   * A longer gap between frames (hidden tab, sleep) is a pause: it restarts the window instead of
   * counting. Shorter stalls count as slow time.
   */
  maxGapMs?: number;
}): QualityMonitor {
  const windowMs = options.windowMs ?? 5000;
  const minFps = options.minFps ?? 24;
  const maxGapMs = options.maxGapMs ?? 5000;
  let reducedMotion = options.reducedMotion;
  let slow = false;
  let windowStart: number | undefined;
  let lastFrame: number | undefined;
  let frames = 0;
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

  return {
    get quality() {
      return current();
    },
    frame(nowMs) {
      if (slow) return;
      if (windowStart === undefined || lastFrame === undefined || nowMs - lastFrame > maxGapMs) {
        windowStart = nowMs;
        frames = 0;
      } else {
        frames++;
      }
      lastFrame = nowMs;
      const elapsed = nowMs - windowStart;
      if (elapsed >= windowMs) {
        if (!warmedUp) {
          warmedUp = true;
        } else if ((frames * 1000) / elapsed < minFps) {
          update(() => {
            slow = true;
          });
        }
        windowStart = nowMs;
        frames = 0;
      }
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
