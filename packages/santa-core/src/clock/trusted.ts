// Interface stub for TDD (T022); implemented in T023.
import type { Clock } from './types.ts';

export interface TrustedClockOptions {
  fetchServerTime: () => Promise<number>;
  deviceNow?: () => number;
  monotonicNow?: () => number;
}

export interface TrustedClock extends Clock {
  sync(): Promise<void>;
  readonly isTrusted: boolean;
}

export function createTrustedClock(_options: TrustedClockOptions): TrustedClock {
  throw new Error('createTrustedClock: not implemented');
}
