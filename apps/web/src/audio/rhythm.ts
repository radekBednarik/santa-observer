// When the next sleigh-bell shake sounds, how loud and at which pitch (specs/008 R3). Pure: the
// scheduler in bellPlayer.ts feeds it the audio clock and a seeded generator.
import type { JourneyPhase } from '@santa/core';
import type { Rng } from './random.ts';

/** Steady trot in flight, an occasional jingle at a stop, or nothing. */
export type BellMode = 'trot' | 'idle' | 'silent';

export interface Shake {
  /** Seconds on the audio clock. */
  time: number;
  /** Loudness of this shake, 0..1, before the distance volume. */
  gain: number;
  /** Playback rate: slightly higher or lower pitch. */
  rate: number;
}

/** Trot beat: about 2.3 shakes a second (FR-003 asks for 1.5 to 3). */
export const TROT_INTERVAL_S = 0.44;
/** Timing jitter of the trot, as a share of the beat (FR-003 allows up to 10%). */
const TROT_JITTER = 0.06;
const TROT_STRONG = 1;
const TROT_WEAK = 0.72;
/** Loudness jitter of the trot, as a share of the accent. */
const TROT_GAIN_JITTER = 0.08;
const TROT_RATE: Range = [0.96, 1.04];
/** Gaps between idle jingles at a stop: mean 3 s (FR-004 asks for at least 1.5 s). */
const IDLE_GAP_S: Range = [1.8, 4.2];
const IDLE_GAIN: Range = [0.3, 0.45];
const IDLE_RATE: Range = [0.94, 1.02];

type Range = readonly [number, number];

const within = ([low, high]: Range, rng: Rng) => low + (high - low) * rng.next();
/** Uniform in [-1, 1). */
const spread = (rng: Rng) => rng.next() * 2 - 1;

export function bellMode(input: { play: boolean; phase: JourneyPhase | null }): BellMode {
  if (!input.play) return 'silent';
  if (input.phase === 'in-flight') return 'trot';
  if (input.phase === 'at-stop') return 'idle';
  return 'silent';
}

/**
 * The shake after `previousTime` (null: none yet, start at once). `index` counts shakes in the
 * current mode, for the trot's strong/weak accent. A shake is never planned before `now`, so a
 * pause or a jump in time resumes the beat instead of firing a burst of missed shakes.
 */
export function planShake(
  mode: BellMode,
  previousTime: number | null,
  now: number,
  rng: Rng,
  index: number,
): Shake | null {
  if (mode === 'silent') return null;
  if (mode === 'trot') {
    const gap = TROT_INTERVAL_S * (1 + TROT_JITTER * spread(rng));
    const accent = index % 2 === 0 ? TROT_STRONG : TROT_WEAK;
    const gain = Math.min(1, accent * (1 + TROT_GAIN_JITTER * spread(rng)));
    const rate = within(TROT_RATE, rng);
    return { time: next(previousTime, gap, now), gain, rate };
  }
  const gap = within(IDLE_GAP_S, rng);
  const gain = within(IDLE_GAIN, rng);
  const rate = within(IDLE_RATE, rng);
  return { time: next(previousTime, gap, now), gain, rate };
}

const next = (previousTime: number | null, gap: number, now: number) =>
  previousTime === null ? now : Math.max(now, previousTime + gap);
