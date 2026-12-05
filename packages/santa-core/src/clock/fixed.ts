import type { Clock } from './types.ts';

/** A clock frozen at `t` (UTC ms); for tests and deterministic rendering. */
export function createFixedClock(t: number): Clock {
  return { now: () => t };
}
