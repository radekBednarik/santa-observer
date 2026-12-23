// When the faint bells sound under the music (specs/027 FR-012, FR-013, research R6): short phrases
// with long pauses while he flies, and one light ring on arrival and on departure. Both voices,
// Santa's sleigh bells and Ježíšek's little bell, follow the same pattern with their own phrases.
// Pure apart from its own small state: the player feeds it the audio clock and schedules what it
// returns.
import type { JourneyPhase } from '@santa/core';

/** In the air, standing at a stop, or not to be heard. */
export type BellMode = 'flying' | 'parked' | 'silent';
export type BellEvent = 'arrival' | 'departure';
/** Which bells ring: Santa's sleigh bells or Ježíšek's little bell (specs/012 FR-016). */
export type BellVoice = 'sleigh' | 'little-bell';

export const PAUSE_MIN_S = 15;
export const PAUSE_MAX_S = 40;

export interface Strike {
  /** Audio-clock time. */
  at: number;
  /** Share of the bells' volume. */
  level: number;
}

/** Strike times are relative to the start of the phrase. */
interface VoiceShape {
  /** Length of the recording. */
  clipS: number;
  phrase: readonly Strike[];
  arrival: readonly Strike[];
  departure: readonly Strike[];
}

export const VOICES: Readonly<Record<BellVoice, VoiceShape>> = {
  // The clip jingles on a 0.3 s pulse and then rings out: a copy 8 pulses later keeps the beat.
  sleigh: {
    clipS: 4.1,
    phrase: [
      { at: 0, level: 1 },
      { at: 2.4, level: 1 },
    ],
    arrival: [{ at: 0, level: 0.8 }],
    departure: [{ at: 0, level: 0.8 }],
  },
  // Czech tradition: the bell rings when Ježíšek has come, so the arrival is the clear one.
  'little-bell': {
    clipS: 1.6,
    phrase: [{ at: 0, level: 0.5 }],
    arrival: [
      { at: 0, level: 0.7 },
      { at: 0.4, level: 0.7 },
      { at: 0.8, level: 0.7 },
    ],
    departure: [{ at: 0, level: 0.5 }],
  },
};

export function bellMode(input: { play: boolean; phase: JourneyPhase | null }): BellMode {
  if (!input.play) return 'silent';
  if (input.phase === 'in-flight') return 'flying';
  if (input.phase === 'at-stop') return 'parked';
  return 'silent';
}

export interface BellPattern {
  /** Strikes to schedule at `now`, given the mode and what has just happened, if anything. */
  update(now: number, mode: BellMode, event: BellEvent | null): Strike[];
}

export function createBellPattern(voice: BellVoice, rng: () => number): BellPattern {
  const shape = VOICES[voice];
  /** When the latest bells have rung out. */
  let quietSince: number | null = null;
  let nextPhrase: number | null = null;
  const pause = () => PAUSE_MIN_S + (PAUSE_MAX_S - PAUSE_MIN_S) * rng();

  const ring = (now: number, strikes: readonly Strike[]): Strike[] => {
    quietSince = now + (strikes.at(-1)?.at ?? 0) + shape.clipS;
    nextPhrase = quietSince + pause();
    return strikes.map(({ at, level }) => ({ at: now + at, level }));
  };

  return {
    update(now, mode, event) {
      if (mode === 'silent') {
        nextPhrase = null;
        return [];
      }
      if (event && (quietSince === null || now >= quietSince + PAUSE_MIN_S))
        return ring(now, shape[event]);
      if (mode !== 'flying') return [];
      if (nextPhrase === null && quietSince !== null) {
        // Heard before, then hidden or switched off: a full pause first, so that changing tabs
        // does not set the bells off every time.
        nextPhrase = now + pause();
      }
      return nextPhrase !== null && now < nextPhrase ? [] : ring(now, shape.phrase);
    },
  };
}
