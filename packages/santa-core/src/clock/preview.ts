// Sped-up replay of the journey (FR-023 to FR-025, data-model.md "Preview Session"). It is just
// another Clock: everything downstream is identical to live mode, which gives FR-024.
import type { Clock } from './types.ts';

export const PREVIEW_SPEEDS = [1, 60, 600] as const;
export type PreviewSpeed = (typeof PREVIEW_SPEEDS)[number];
export type PreviewStatus = 'playing' | 'paused' | 'ended';

export interface PreviewClock extends Clock {
  play(): void;
  pause(): void;
  restart(): void;
  setSpeed(speed: PreviewSpeed): void;
  readonly speed: PreviewSpeed;
  readonly status: PreviewStatus;
}

export function createPreviewClock(options: {
  startUtc: number;
  endUtc: number;
  realNow?: () => number;
  /** Where to start (clamped into the night); default `startUtc` (specs/012 bringer switch). */
  atUtc?: number;
  /** Initial speed; default 60. */
  speed?: PreviewSpeed;
  /** Start paused; default playing. */
  paused?: boolean;
}): PreviewClock {
  const { startUtc, endUtc } = options;
  const realNow = options.realNow ?? (() => performance.now());

  // Journey time = anchorJourney + (realNow - anchorReal) * speed while playing.
  let speed: PreviewSpeed = options.speed ?? 60;
  let playing = options.paused !== true;
  let anchorJourney = Math.min(endUtc, Math.max(startUtc, options.atUtc ?? startUtc));
  let anchorReal = realNow();

  const current = () => {
    const elapsed = playing ? (realNow() - anchorReal) * speed : 0;
    return Math.min(endUtc, anchorJourney + elapsed);
  };
  const reanchor = () => {
    anchorJourney = current();
    anchorReal = realNow();
  };

  return {
    now: current,
    play() {
      if (playing) return;
      anchorReal = realNow();
      playing = true;
    },
    pause() {
      if (!playing) return;
      reanchor();
      playing = false;
    },
    restart() {
      anchorJourney = startUtc;
      anchorReal = realNow();
      playing = true;
    },
    setSpeed(next) {
      reanchor();
      speed = next;
    },
    get speed() {
      return speed;
    },
    get status(): PreviewStatus {
      if (current() >= endUtc) return 'ended';
      return playing ? 'playing' : 'paused';
    },
  };
}
