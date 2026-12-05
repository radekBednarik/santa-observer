// Interface stub for TDD (T066); implemented in T069.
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

export function createPreviewClock(_options: {
  startUtc: number;
  endUtc: number;
  realNow?: () => number;
}): PreviewClock {
  throw new Error('createPreviewClock: not implemented');
}
