// Encounter sounds (specs/024 FR-014, research R6): one short sound per kind when an encounter's
// act begins while watching live: a jet whoosh, a UFO warble, a portal shimmer, a stork's bill
// clatter, three station beeps, goose honks, a balloon squeak and pop. Synthesised in the browser
// on the bell player's context (no recorded files), like the refreshment sounds.
import type { EncounterKind, EncounterState } from '@santa/core';
import { mulberry32 } from '../map/model/gifts.ts';
import { MAX_LIVE_STEP_MS, type SynthContext } from './refreshmentSounds.ts';

export interface EncounterCueFrame {
  encounter: EncounterState;
  nowUtc: number;
}

/**
 * The kind to sound now, or null: only when the act starts on a live step (not after a jump in
 * time, a route or gift-bringer switch, or on the first frame).
 */
export function encounterCue(
  prev: EncounterCueFrame | null,
  next: EncounterCueFrame,
  switched: boolean,
): EncounterKind | null {
  const cur = next.encounter.current;
  if (prev === null || switched || cur?.phase !== 'act') return null;
  const step = next.nowUtc - prev.nowUtc;
  if (step < 0 || step > MAX_LIVE_STEP_MS) return null;
  const was = prev.encounter.current;
  return was?.phase === 'act' && was.index === cur.index ? null : cur.kind;
}

/** Encounter sounds sit at about the bells' level. */
export const ENCOUNTER_SOUND_LEVEL = 0.7;
const NOISE_SEED = 2412;
const NOISE_S = 2.5;

type Ctx = SynthContext;
type Voice = {
  sources: { stop(when?: number): void; disconnect(): void; onended: (() => void) | null }[];
  nodes: { disconnect(): void }[];
};

export interface EncounterSynth {
  /** Play the kind's sound at `gain` of distance volume. */
  play(kind: EncounterKind, gain: number): void;
  stopAll(): void;
  dispose(): void;
  readonly state: Readonly<{ played: number }>;
}

export function createEncounterSynth(ctx: Ctx, destination: unknown): EncounterSynth {
  const state = { played: 0 };
  const live = new Set<Voice>();
  let noise: ReturnType<Ctx['createBuffer']> | null = null;
  let disposed = false;

  const release = (voice: Voice) => {
    live.delete(voice);
    for (const s of voice.sources) {
      s.onended = null;
      s.disconnect();
    }
    for (const n of voice.nodes) n.disconnect();
  };
  const track = (voice: Voice) => {
    live.add(voice);
    let remaining = voice.sources.length;
    for (const s of voice.sources) {
      s.onended = () => {
        remaining--;
        if (remaining === 0) release(voice);
      };
    }
  };
  const noiseBuffer = () => {
    if (noise) return noise;
    const length = Math.max(1, Math.ceil(ctx.sampleRate * NOISE_S));
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    const rng = mulberry32(NOISE_SEED);
    for (let i = 0; i < length; i++) data[i] = rng() * 2 - 1;
    return noise;
  };

  /** An envelope gain: swell to `level` at `at`, hold, fade from `at + hold`. */
  const envelope = (level: number, at: number, attack: number, hold: number, decay: number) => {
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setTargetAtTime(level, at, attack);
    env.gain.setTargetAtTime(0, at + hold, decay);
    env.connect(destination);
    return env;
  };

  /** A tone of `type` from `from` Hz gliding to `to` Hz. */
  const tone = (
    type: string,
    from: number,
    to: number,
    at: number,
    length: number,
    level: number,
    voice: Voice,
  ) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = from;
    if (to !== from) osc.frequency.setTargetAtTime(to, at, length / 3);
    const env = envelope(level, at, 0.01, length * 0.7, length * 0.1);
    osc.connect(env);
    osc.start(at);
    osc.stop(at + length + 0.2);
    voice.sources.push(osc);
    voice.nodes.push(env);
    return osc;
  };

  /** Filtered noise: a whoosh, a clack or a pop. */
  const hiss = (
    filterType: string,
    hz: number,
    toHz: number,
    at: number,
    length: number,
    level: number,
    voice: Voice,
  ) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = hz;
    if (toHz !== hz) filter.frequency.setTargetAtTime(toHz, at, length / 3);
    filter.Q.value = 1.2;
    const env = envelope(level, at, Math.min(0.3, length / 4), length * 0.5, length / 5);
    source.connect(filter);
    filter.connect(env);
    source.start(at);
    source.stop(at + Math.min(NOISE_S, length + 0.3));
    voice.sources.push(source);
    voice.nodes.push(filter, env);
  };

  const SOUNDS: Readonly<Record<EncounterKind, (at: number, level: number, v: Voice) => void>> = {
    jets: (at, level, v) => {
      hiss('lowpass', 300, 2400, at, 2.2, level, v);
    },
    ufo: (at, level, v) => {
      const osc = tone('sine', 420, 900, at, 2, level * 0.6, v);
      // Vibrato: an LFO swings the pitch.
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 7;
      const depth = ctx.createGain();
      depth.gain.value = 60;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + 2.2);
      v.sources.push(lfo);
      v.nodes.push(depth);
    },
    parallel: (at, level, v) => {
      for (const hz of [523, 659, 784]) tone('sine', hz, hz * 2, at, 2, level * 0.3, v);
    },
    stork: (at, level, v) => {
      for (let i = 0; i < 6; i++) hiss('highpass', 2200, 2200, at + i * 0.09, 0.05, level, v);
    },
    station: (at, level, v) => {
      for (let i = 0; i < 3; i++) tone('square', 1200, 1200, at + i * 0.3, 0.12, level * 0.3, v);
    },
    geese: (at, level, v) => {
      for (let i = 0; i < 3; i++) tone('sawtooth', 340, 290, at + i * 0.45, 0.25, level * 0.35, v);
    },
    balloons: (at, level, v) => {
      tone('sine', 900, 1400, at, 0.35, level * 0.4, v);
      hiss('bandpass', 1500, 1500, at + 1, 0.06, level, v);
    },
  };

  function stopAll() {
    for (const voice of [...live]) {
      for (const s of voice.sources) {
        try {
          s.stop();
        } catch {
          // Already stopped.
        }
      }
      release(voice);
    }
  }

  return {
    state,
    play(kind, gain) {
      if (disposed) return;
      const level =
        (Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 0) * ENCOUNTER_SOUND_LEVEL;
      if (level === 0) return;
      const voice: Voice = { sources: [], nodes: [] };
      SOUNDS[kind](ctx.currentTime, level, voice);
      track(voice);
      state.played++;
    },
    stopAll,
    dispose() {
      if (disposed) return;
      stopAll();
      disposed = true;
    },
  };
}
