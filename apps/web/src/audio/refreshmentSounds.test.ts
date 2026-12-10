import { describe, expect, it, vi } from 'vitest';
import type { CurrentRefreshment, RefreshmentState } from '@santa/core';
import {
  createRefreshmentSynth,
  DRONE_LEVEL,
  isSynthContext,
  refreshmentCues,
  SIP_BURSTS,
  SIP_LEVEL,
  type CueFrame,
} from './refreshmentSounds.ts';

const T0 = Date.UTC(2026, 11, 24, 20);

function current(over: Partial<CurrentRefreshment> = {}): CurrentRefreshment {
  return {
    index: 3,
    kind: 'air-drop',
    phase: 'fly-in',
    phaseProgress: 0.5,
    startUtc: T0,
    endUtc: T0 + 120_000,
    ...over,
  };
}

function frame(cur: CurrentRefreshment | null, nowUtc = T0): CueFrame {
  const refreshment: RefreshmentState = {
    current: cur,
    nextIndex: null,
    nextStartUtc: null,
    mugs: 0,
  };
  return { refreshment, nowUtc };
}

describe('refreshmentCues (specs/016 FR-024, FR-025, research R9)', () => {
  it('drones through every phase of Santa air drop', () => {
    for (const phase of ['fly-in', 'lower', 'drinking', 'raise', 'fly-away'] as const) {
      const cues = refreshmentCues({
        prev: null,
        next: frame(current({ phase })),
        bringer: 'santa',
        switched: false,
      });
      expect(cues.drone).toBe(true);
    }
  });

  it('never drones for Ježíšek (his angels make no engine sound), at a pit stop or in between', () => {
    const cases: [CueFrame, 'santa' | 'jezisek'][] = [
      [frame(current({ phase: 'lower' })), 'jezisek'],
      [frame(current({ kind: 'pit-stop', phase: 'landing' })), 'santa'],
      [frame(null), 'santa'],
    ];
    for (const [next, bringer] of cases) {
      expect(refreshmentCues({ prev: null, next, bringer, switched: false }).drone).toBe(false);
    }
  });

  it('sips once when drinking starts while watching live', () => {
    const prev = frame(current({ phase: 'lower' }), T0);
    const next = frame(current({ phase: 'drinking' }), T0 + 16);
    expect(refreshmentCues({ prev, next, bringer: 'santa', switched: false }).sip).toBe(true);
    const again = frame(current({ phase: 'drinking' }), T0 + 32);
    expect(
      refreshmentCues({ prev: next, next: again, bringer: 'santa', switched: false }).sip,
    ).toBe(false);
  });

  it('sips at a pit stop and for Ježíšek too', () => {
    const prev = frame(current({ kind: 'pit-stop', phase: 'landing' }), T0);
    const next = frame(current({ kind: 'pit-stop', phase: 'drinking' }), T0 + 1000);
    expect(refreshmentCues({ prev, next, bringer: 'jezisek', switched: false }).sip).toBe(true);
  });

  it('sips when the previous frame had no refreshment, or another one drinking', () => {
    const next = frame(current({ phase: 'drinking' }), T0 + 500);
    expect(
      refreshmentCues({ prev: frame(null, T0), next, bringer: 'santa', switched: false }).sip,
    ).toBe(true);
    const other = frame(current({ index: 2, phase: 'drinking' }), T0);
    expect(refreshmentCues({ prev: other, next, bringer: 'santa', switched: false }).sip).toBe(
      true,
    );
  });

  it('allows a frame gap of exactly 2 s, not more (a jump)', () => {
    const prev = frame(current({ phase: 'lower' }), T0);
    const at = (ms: number) => frame(current({ phase: 'drinking' }), T0 + ms);
    expect(refreshmentCues({ prev, next: at(2000), bringer: 'santa', switched: false }).sip).toBe(
      true,
    );
    expect(refreshmentCues({ prev, next: at(2001), bringer: 'santa', switched: false }).sip).toBe(
      false,
    );
  });

  it('never sips after a backwards move, a switch, or on the first frame', () => {
    const next = frame(current({ phase: 'drinking' }), T0);
    const later = frame(current({ phase: 'raise' }), T0 + 1000);
    expect(refreshmentCues({ prev: later, next, bringer: 'santa', switched: false }).sip).toBe(
      false,
    );
    const before = frame(current({ phase: 'lower' }), T0 - 100);
    expect(refreshmentCues({ prev: before, next, bringer: 'santa', switched: true }).sip).toBe(
      false,
    );
    expect(refreshmentCues({ prev: null, next, bringer: 'santa', switched: false }).sip).toBe(
      false,
    );
  });

  it('still drones after a jump into an air drop (only the sip is suppressed)', () => {
    const prev = frame(null, T0 - 3_600_000);
    const next = frame(current({ phase: 'drinking' }), T0);
    expect(refreshmentCues({ prev, next, bringer: 'santa', switched: false })).toEqual({
      drone: true,
      sip: false,
    });
  });
});

class FakeParam {
  value = 0;
  targets: number[] = [];
  setTargetAtTime(value: number) {
    this.targets.push(value);
    this.value = value;
  }
  cancelScheduledValues() {}
}

class FakeNode {
  connections: unknown[] = [];
  disconnected = false;
  connect(destination: unknown) {
    this.connections.push(destination);
  }
  disconnect() {
    this.disconnected = true;
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeScheduled extends FakeNode {
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  start(when = 0) {
    this.startedAt = when;
  }
  stop(when = 0) {
    this.stoppedAt = when;
  }
  /** What the browser does when the stop time is reached. */
  end() {
    this.onended?.();
  }
}

class FakeOscillator extends FakeScheduled {
  type = 'sine';
  frequency = new FakeParam();
}

class FakeSource extends FakeScheduled {
  buffer: unknown = null;
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  frequency = new FakeParam();
  Q = new FakeParam();
}

function fakeContext() {
  const oscillators: FakeOscillator[] = [];
  const sources: FakeSource[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];
  const buffers: Float32Array[] = [];
  const ctx = {
    currentTime: 10,
    sampleRate: 8000,
    createGain: vi.fn(() => {
      const g = new FakeGain();
      gains.push(g);
      return g;
    }),
    createOscillator: vi.fn(() => {
      const o = new FakeOscillator();
      oscillators.push(o);
      return o;
    }),
    createBiquadFilter: vi.fn(() => {
      const f = new FakeFilter();
      filters.push(f);
      return f;
    }),
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      buffers.push(data);
      return { getChannelData: () => data };
    }),
    createBufferSource: vi.fn(() => {
      const s = new FakeSource();
      sources.push(s);
      return s;
    }),
  };
  const destination = { name: 'destination' };
  return { ctx, destination, oscillators, sources, gains, filters, buffers };
}

describe('isSynthContext', () => {
  it('accepts a context that can make oscillators, filters and buffers', () => {
    expect(isSynthContext(fakeContext().ctx)).toBe(true);
    expect(isSynthContext({ currentTime: 0, createGain: () => ({}) })).toBe(false);
    expect(isSynthContext(null)).toBe(false);
  });
});

describe('createRefreshmentSynth (specs/016 FR-024: generated in the browser)', () => {
  it('starts a propeller drone: two detuned sawtooths, low-pass, an 18 Hz wobble, fading in', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.setDrone(true, 0.8);
    expect(synth.state.drone).toBe(true);
    const saws = f.oscillators.filter((o) => o.type === 'sawtooth');
    expect(saws).toHaveLength(2);
    const [a, b] = saws.map((o) => o.frequency.value);
    expect(a).toBeGreaterThanOrEqual(90);
    expect(b).toBeLessThanOrEqual(110);
    expect(a).not.toBe(b);
    const lfo = f.oscillators.find((o) => o.type !== 'sawtooth');
    expect(lfo?.frequency.value).toBeCloseTo(18, 0);
    expect(f.filters.some((x) => x.type === 'lowpass')).toBe(true);
    for (const o of f.oscillators) expect(o.startedAt).not.toBeNull();
    const out = f.gains.find((g) => g.connections.includes(f.destination));
    // Reached by a ramp from silence (the fake applies targets at once), never set directly.
    expect(out?.gain.targets).toHaveLength(1);
    expect(out?.gain.targets[0]).toBeCloseTo(0.8 * DRONE_LEVEL);
  });

  it('follows the distance gain smoothly without restarting the drone', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.setDrone(true, 0.8);
    synth.setDrone(true, 0.4);
    expect(f.oscillators).toHaveLength(3);
    const out = f.gains.find((g) => g.connections.includes(f.destination));
    expect(out?.gain.targets.at(-1)).toBeCloseTo(0.4 * DRONE_LEVEL);
  });

  it('fades the drone out, then stops and disconnects its oscillators', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.setDrone(true, 1);
    synth.setDrone(false, 1);
    expect(synth.state.drone).toBe(false);
    const out = f.gains.find((g) => g.connections.includes(f.destination));
    expect(out?.gain.targets.at(-1)).toBe(0);
    for (const o of f.oscillators) {
      expect(o.stoppedAt).toBeGreaterThan(f.ctx.currentTime + 0.5);
      expect(o.stoppedAt).toBeLessThanOrEqual(f.ctx.currentTime + 1.2);
      o.end();
      expect(o.disconnected).toBe(true);
    }
    expect(out?.disconnected).toBe(true);
    // Off again is a no-op; on again builds a fresh drone.
    synth.setDrone(false, 1);
    synth.setDrone(true, 1);
    expect(f.oscillators).toHaveLength(6);
  });

  it('sips: short band-passed noise bursts from a generated buffer', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.sip(0.5);
    expect(synth.state.sips).toBe(1);
    expect(f.sources).toHaveLength(SIP_BURSTS);
    expect(SIP_BURSTS).toBeGreaterThanOrEqual(2);
    expect(SIP_BURSTS).toBeLessThanOrEqual(3);
    expect(f.buffers).toHaveLength(1);
    expect(f.buffers[0]?.some((v) => v !== 0)).toBe(true);
    expect(f.filters.filter((x) => x.type === 'bandpass')).toHaveLength(SIP_BURSTS);
    for (const s of f.sources) {
      expect(s.startedAt).toBeGreaterThanOrEqual(f.ctx.currentTime);
      expect((s.stoppedAt ?? 0) - (s.startedAt ?? 0)).toBeCloseTo(0.15, 2);
    }
    const peaks = f.gains.map((g) => Math.max(...g.gain.targets));
    expect(Math.max(...peaks)).toBeCloseTo(0.5 * SIP_LEVEL);
    // The noise is generated once and reused.
    synth.sip(0.5);
    expect(f.buffers).toHaveLength(1);
    expect(synth.state.sips).toBe(2);
    // A burst that ended cleans up after itself.
    f.sources[0]?.end();
    expect(f.sources[0]?.disconnected).toBe(true);
  });

  it('a silent sip (gain 0) plays nothing and is not counted', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.sip(0);
    expect(f.sources).toHaveLength(0);
    expect(synth.state.sips).toBe(0);
  });

  it('stopAll silences everything at once (page hidden)', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.setDrone(true, 1);
    synth.sip(1);
    synth.stopAll();
    expect(synth.state.drone).toBe(false);
    for (const node of [...f.oscillators, ...f.sources]) {
      expect(node.stoppedAt).not.toBeNull();
      expect(node.disconnected).toBe(true);
    }
  });

  it('is dead after dispose', () => {
    const f = fakeContext();
    const synth = createRefreshmentSynth(f.ctx, f.destination);
    synth.setDrone(true, 1);
    synth.dispose();
    expect(f.oscillators.every((o) => o.disconnected)).toBe(true);
    synth.setDrone(true, 1);
    synth.sip(1);
    expect(f.oscillators).toHaveLength(3);
    expect(f.sources).toHaveLength(0);
    expect(synth.state.drone).toBe(false);
  });
});
