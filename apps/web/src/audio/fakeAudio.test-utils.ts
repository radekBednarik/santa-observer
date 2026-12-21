// A small Web Audio fake for the synth tests (specs/016, specs/024).
import { vi } from 'vitest';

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

export function fakeContext() {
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
