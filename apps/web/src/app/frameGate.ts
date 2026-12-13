// Frame cap (specs/019 FR-001 to FR-003, research R4): decides, for each animation frame, whether
// the journey updates in it. It keeps a cadence of one update per interval, so on a display whose
// frame time is not a divisor of the interval (75, 90, 144 Hz) it still reaches the cap on average
// instead of falling to the next lower divisor; a frame up to `toleranceMs` early still counts,
// so a 60 Hz display with normal jitter loses no frame under a 60 fps cap.

export interface FrameGate {
  /** True when the frame at `nowMs` (a monotonic time) should update. */
  shouldRun(nowMs: number): boolean;
  /** Forget the cadence: the next frame updates (e.g. after the page was hidden). */
  reset(): void;
  /** Change the interval; the current cadence point is kept. */
  setInterval(intervalMs: number): void;
}

export function createFrameGate(options: { intervalMs: number; toleranceMs?: number }): FrameGate {
  let intervalMs = options.intervalMs;
  const toleranceMs = options.toleranceMs ?? 2;
  let cadence: number | undefined;

  return {
    shouldRun(nowMs) {
      if (cadence !== undefined && nowMs - cadence < intervalMs - toleranceMs) return false;
      const next = cadence === undefined ? nowMs : cadence + intervalMs;
      // Far behind (a stall, a hidden tab): start again from now rather than catching up.
      cadence = nowMs - next > intervalMs ? nowMs : next;
      return true;
    },
    reset() {
      cadence = undefined;
    },
    setInterval(next) {
      intervalMs = next;
    },
  };
}
