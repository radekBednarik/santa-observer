// Refreshment sounds (specs/016 FR-024, FR-025, research R9): a propeller drone while Santa's elf
// pilot flies an air drop in, and a short sip when a drinking phase starts. Both are synthesised
// in the browser (no recorded files, so nothing to license) on the bell player's AudioContext, so
// unlocking, the sound switch and page visibility work exactly as for the bells.
import type { RefreshmentState } from '@santa/core';
import { mulberry32 } from '../map/model/gifts.ts';

/** One frame of the clock as the cue planner sees it. */
export interface CueFrame {
  refreshment: RefreshmentState;
  nowUtc: number;
}

export interface CueInput {
  /** The previous frame, or null on the first one. */
  prev: CueFrame | null;
  next: CueFrame;
  bringer: 'santa' | 'jezisek';
  /** The route or gift-bringer changed since the previous frame. */
  switched: boolean;
}

export interface Cues {
  /** The propeller drone should be sounding. */
  drone: boolean;
  /** Play one sip now. */
  sip: boolean;
}

/**
 * Frames further apart than this are a jump in time (preview scrub, a tab back from the
 * background), not live watching: a drinking phase reached by a jump does not sip (FR-025).
 */
export const MAX_LIVE_STEP_MS = 2000;

/** What should sound on this frame; pure, so the hook stays a thin adapter. */
export function refreshmentCues(input: CueInput): Cues {
  const cur = input.next.refreshment.current;
  // Ježíšek's air drop is carried by two angels: wings make no engine noise.
  const drone = input.bringer === 'santa' && cur?.kind === 'air-drop';
  const { prev } = input;
  if (prev === null || input.switched || cur?.phase !== 'drinking') return { drone, sip: false };
  const step = input.next.nowUtc - prev.nowUtc;
  if (step < 0 || step > MAX_LIVE_STEP_MS) return { drone, sip: false };
  const was = prev.refreshment.current;
  const alreadyDrinking = was?.phase === 'drinking' && was.index === cur.index;
  return { drone, sip: !alreadyDrinking };
}

// The parts of Web Audio the synth uses: a structural subset, so tests can pass a small fake.
interface Param {
  value: number;
  setTargetAtTime(value: number, startTime: number, timeConstant: number): unknown;
  cancelScheduledValues(startTime: number): unknown;
}

interface Node {
  connect(destination: unknown): unknown;
  disconnect(): void;
}

interface GainNodeLike extends Node {
  gain: Param;
}

interface ScheduledNode extends Node {
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

interface OscillatorLike extends ScheduledNode {
  type: string;
  frequency: Param;
}

interface BufferSourceLike extends ScheduledNode {
  buffer: unknown;
}

interface FilterLike extends Node {
  type: string;
  frequency: Param;
  Q: Param;
}

interface NoiseBuffer {
  getChannelData(channel: number): Float32Array;
}

export interface SynthContext {
  readonly currentTime: number;
  readonly sampleRate: number;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorLike;
  createBiquadFilter(): FilterLike;
  createBuffer(channels: number, length: number, sampleRate: number): NoiseBuffer;
  createBufferSource(): BufferSourceLike;
}

/** Whether `value` is a context the synth can play on (a real AudioContext is). */
export function isSynthContext(value: unknown): value is SynthContext {
  if (typeof value !== 'object' || value === null) return false;
  const ctx = value as Record<string, unknown>;
  return ['createGain', 'createOscillator', 'createBiquadFilter', 'createBuffer'].every(
    (name) => typeof ctx[name] === 'function',
  );
}

/** The drone sits under the bells: present, never louder than the jingle. */
export const DRONE_LEVEL = 0.45;
/** The sip is short, so it plays near the bells' level to be clearly heard. */
export const SIP_LEVEL = 0.9;
/** Gulps per sip. */
export const SIP_BURSTS = 3;

/** Fade in and out over about 0.8 s: setTargetAtTime reaches ~95 % after three time constants. */
const DRONE_FADE_S = 0.8;
const DRONE_TIME_CONSTANT_S = DRONE_FADE_S / 3;
/** Two saws a few hertz apart beat against each other like an engine. */
const DRONE_FREQS_HZ = [96, 104] as const;
const DRONE_CUTOFF_HZ = 420;
/** Blade rate of the propeller: the amplitude wobbles this many times a second. */
const PROPELLER_HZ = 18;
/** Share of the drone the wobble takes away at its trough. */
const WOBBLE_DEPTH = 0.35;

const BURST_S = 0.15;
const BURST_GAP_S = 0.22;
/** Centre frequencies of the gulps: a falling pitch, like a mug emptying. */
const BURST_FREQS_HZ = [1100, 950, 820] as const;
const BURST_ATTACK_S = 0.012;
const BURST_DECAY_S = 0.035;
/** Seed of the noise: the same night sounds the same in tests. */
const NOISE_SEED = 1612;

export interface RefreshmentSynthState {
  drone: boolean;
  /** Sips started so far. */
  sips: number;
}

export interface RefreshmentSynth {
  /** Drone on (fading in, then following `gain`) or off (fading out); `gain` is distance gain. */
  setDrone(on: boolean, gain: number): void;
  /** Start one sip at `gain` of distance volume. */
  sip(gain: number): void;
  /** Silence everything at once (page hidden). */
  stopAll(): void;
  /** Stop everything; the synth is dead afterwards. */
  dispose(): void;
  readonly state: Readonly<RefreshmentSynthState>;
}

interface Drone {
  out: GainNodeLike;
  nodes: Node[];
  sources: ScheduledNode[];
}

const clampGain = (gain: number) => (Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 0);

export function createRefreshmentSynth(ctx: SynthContext, destination: unknown): RefreshmentSynth {
  const state: RefreshmentSynthState = { drone: false, sips: 0 };
  let drone: Drone | null = null;
  let droneGain = -1;
  let noise: NoiseBuffer | null = null;
  let disposed = false;
  /** Everything still sounding (or fading), so stopAll can reach it. */
  const live = new Set<{ sources: ScheduledNode[]; nodes: Node[] }>();

  const release = (voice: { sources: ScheduledNode[]; nodes: Node[] }) => {
    live.delete(voice);
    for (const s of voice.sources) {
      s.onended = null;
      s.disconnect();
    }
    for (const n of voice.nodes) n.disconnect();
  };

  const hardStop = (voice: { sources: ScheduledNode[]; nodes: Node[] }) => {
    for (const s of voice.sources) {
      try {
        s.stop();
      } catch {
        // Already stopped.
      }
    }
    release(voice);
  };

  /** Release the voice's graph once its last source has ended. */
  const releaseWhenEnded = (voice: { sources: ScheduledNode[]; nodes: Node[] }) => {
    let remaining = voice.sources.length;
    for (const s of voice.sources) {
      s.onended = () => {
        s.onended = null;
        s.disconnect();
        remaining--;
        if (remaining === 0) release(voice);
      };
    }
  };

  const buildDrone = (): Drone => {
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(destination);
    const wobble = ctx.createGain();
    wobble.gain.value = 1 - WOBBLE_DEPTH;
    wobble.connect(out);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = DRONE_CUTOFF_HZ;
    filter.Q.value = 0.7;
    filter.connect(wobble);
    const sources: ScheduledNode[] = [];
    for (const hz of DRONE_FREQS_HZ) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz;
      osc.connect(filter);
      sources.push(osc);
    }
    // The LFO swings the wobble gain around its base: a propeller's chop.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = PROPELLER_HZ;
    const depth = ctx.createGain();
    depth.gain.value = WOBBLE_DEPTH;
    lfo.connect(depth);
    depth.connect(wobble.gain);
    sources.push(lfo);
    for (const s of sources) s.start(now);
    return { out, nodes: [out, wobble, filter, depth], sources };
  };

  const noiseBuffer = (): NoiseBuffer => {
    if (noise) return noise;
    const length = Math.max(1, Math.ceil(ctx.sampleRate * BURST_S));
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    const rng = mulberry32(NOISE_SEED);
    for (let i = 0; i < length; i++) data[i] = rng() * 2 - 1;
    return noise;
  };

  const stopDrone = (fade: boolean) => {
    if (!drone) return;
    const voice = drone;
    drone = null;
    droneGain = -1;
    state.drone = false;
    if (!fade) {
      hardStop(voice);
      return;
    }
    const now = ctx.currentTime;
    voice.out.gain.cancelScheduledValues(now);
    voice.out.gain.setTargetAtTime(0, now, DRONE_TIME_CONSTANT_S);
    // Stopping on the audio clock needs no timer; onended then frees the graph.
    releaseWhenEnded(voice);
    for (const s of voice.sources) s.stop(now + DRONE_FADE_S);
  };

  function stopAll() {
    drone = null;
    droneGain = -1;
    state.drone = false;
    for (const voice of [...live]) hardStop(voice);
  }

  return {
    state,
    setDrone(on, gain) {
      if (disposed) return;
      if (!on) {
        stopDrone(true);
        return;
      }
      if (!drone) {
        drone = buildDrone();
        live.add(drone);
        state.drone = true;
      }
      const level = clampGain(gain) * DRONE_LEVEL;
      if (level === droneGain) return;
      droneGain = level;
      drone.out.gain.cancelScheduledValues(ctx.currentTime);
      drone.out.gain.setTargetAtTime(level, ctx.currentTime, DRONE_TIME_CONSTANT_S);
    },
    sip(gain) {
      if (disposed) return;
      const level = clampGain(gain) * SIP_LEVEL;
      if (level === 0) return;
      const buffer = noiseBuffer();
      const now = ctx.currentTime;
      for (let i = 0; i < SIP_BURSTS; i++) {
        const at = now + i * BURST_GAP_S;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = BURST_FREQS_HZ[i % BURST_FREQS_HZ.length] ?? 1000;
        filter.Q.value = 1.4;
        const env = ctx.createGain();
        env.gain.value = 0;
        // A quick swell and a quicker fall: a gulp, not a hiss.
        env.gain.setTargetAtTime(level, at, BURST_ATTACK_S);
        env.gain.setTargetAtTime(0, at + BURST_S * 0.4, BURST_DECAY_S);
        source.connect(filter);
        filter.connect(env);
        env.connect(destination);
        const voice = { sources: [source], nodes: [filter, env] };
        live.add(voice);
        releaseWhenEnded(voice);
        source.start(at);
        source.stop(at + BURST_S);
      }
      state.sips++;
    },
    stopAll,
    dispose() {
      if (disposed) return;
      stopAll();
      disposed = true;
    },
  };
}
