import { describe, expect, it, vi } from 'vitest';
import {
  bringerRoute,
  createFixedClock,
  getJourneyState,
  departureUtc,
  parseRoute,
  type Clock,
  type JourneyState,
} from '@santa/core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTicker, type SantaDebugState } from './ticker.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const T0 = departureUtc(route, 2026) + 3_600_000;

function setup(clock: Clock = createFixedClock(T0)) {
  const frames: { id: number; cb: () => void }[] = [];
  let nextId = 1;
  let mono = 0;
  const snapshots: JourneyState[] = [];
  const snapshotTimes: number[] = [];
  const documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const debugTarget: { __SANTA_STATE__?: SantaDebugState } = {};
  const onTick = vi.fn();
  const ticker = createTicker({
    route,
    clock,
    onSnapshot: (s, now) => {
      snapshots.push(s);
      snapshotTimes.push(now);
    },
    onTick,
    requestFrame: (cb) => {
      const id = nextId++;
      frames.push({ id, cb });
      return id;
    },
    cancelFrame: (id) => {
      const index = frames.findIndex((f) => f.id === id);
      if (index >= 0) frames.splice(index, 1);
    },
    monotonicNow: () => mono,
    documentTarget,
    debugTarget,
  });
  const step = (ms = 16) => {
    mono += ms;
    const next = frames.shift();
    next?.cb();
  };
  return { ticker, snapshots, snapshotTimes, step, documentTarget, debugTarget, onTick, frames };
}

describe('createTicker', () => {
  it('publishes every clock second exactly once at 60 Hz, so the countdown never skips', () => {
    const elapsed = { ms: 0 };
    const env = setup({ now: () => T0 + 400 + elapsed.ms });
    env.ticker.start();
    for (let i = 0; i < 200 * 60; i++) {
      elapsed.ms += 1000 / 60;
      env.step(1000 / 60);
    }
    const seconds = env.snapshotTimes.map((t) => Math.floor(t / 1000));
    for (let i = 1; i < seconds.length; i++) {
      expect(seconds[i]! - seconds[i - 1]!, `snapshot ${String(i)}`).toBe(1);
    }
    expect(seconds.length).toBeGreaterThanOrEqual(200);
    env.ticker.stop();
  });

  it('publishes the next second on time after a forced snapshot (e.g. a time sync)', () => {
    const elapsed = { ms: 0 };
    const env = setup({ now: () => T0 + elapsed.ms });
    env.ticker.start();
    const step = (ms: number) => {
      elapsed.ms += ms;
      env.step(ms);
    };
    while (elapsed.ms < 2900) step(1000 / 60);
    env.ticker.refresh(); // forced, late in a second
    const before = env.snapshotTimes.length;
    while (elapsed.ms < 3020) step(1000 / 60);
    // The second that started at 3000 ms is out within a frame, not held back by the refresh.
    expect(env.snapshotTimes.slice(before).some((t) => t - T0 >= 3000 && t - T0 < 3020)).toBe(true);
    env.ticker.stop();
  });

  it('limits snapshots to two per second when the clock runs fast (preview at 600x)', () => {
    const elapsed = { ms: 0 };
    const env = setup({ now: () => T0 + elapsed.ms * 600 });
    env.ticker.start();
    for (let i = 0; i < 10 * 60; i++) {
      elapsed.ms += 1000 / 60;
      env.step(1000 / 60);
    }
    expect(env.snapshots.length).toBeLessThanOrEqual(21);
    expect(env.snapshots.length).toBeGreaterThanOrEqual(19);
    env.ticker.stop();
  });

  it('computes the journey state from the clock on start and every frame', () => {
    const env = setup();
    const seen: number[] = [];
    env.ticker.subscribe((_state, now) => seen.push(now));
    env.ticker.start();
    env.step();
    env.step();
    expect(seen).toEqual([T0, T0, T0]);
    expect(env.onTick).toHaveBeenCalledTimes(3);
    env.ticker.stop();
  });

  it('publishes a snapshot immediately and then when the clock reaches the next second', () => {
    const elapsed = { ms: 0 };
    const env = setup({ now: () => T0 + elapsed.ms });
    const step = (ms: number) => {
      elapsed.ms += ms;
      env.step(ms);
    };
    env.ticker.start();
    expect(env.snapshots).toHaveLength(1);
    for (let i = 0; i < 60; i++) step(16); // ~960 ms
    expect(env.snapshots).toHaveLength(1);
    step(50); // crosses 1 s
    expect(env.snapshots).toHaveLength(2);
    env.ticker.stop();
  });

  it('publishes nothing new while the clock stands still', () => {
    const env = setup();
    env.ticker.start();
    for (let i = 0; i < 300; i++) env.step(16);
    expect(env.snapshots).toHaveLength(1);
    env.ticker.stop();
  });

  it('exposes a frozen debug state with the current instant and season year', () => {
    const env = setup();
    env.ticker.start();
    const debug = env.debugTarget.__SANTA_STATE__;
    expect(debug?.nowUtc).toBe(T0);
    expect(debug?.year).toBe(2026);
    expect(debug?.phase).toBe('in-flight');
    expect(Object.isFrozen(debug)).toBe(true);
    env.ticker.stop();
  });

  it('jumps to the current state when the tab becomes visible again (no replay)', () => {
    let now = T0;
    const env = setup({ now: () => now });
    env.ticker.start();
    const before = env.snapshots.length;
    now = T0 + 2 * 3_600_000; // two hours later, no frames ran while hidden
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(env.snapshots).toHaveLength(before + 1);
    expect(env.debugTarget.__SANTA_STATE__?.nowUtc).toBe(now);
    env.ticker.stop();
  });

  it('switches clocks immediately', () => {
    const env = setup();
    env.ticker.start();
    env.ticker.setClock(createFixedClock(T0 - 86_400_000));
    expect(env.debugTarget.__SANTA_STATE__?.phase).toBe('pre-departure');
    env.ticker.stop();
  });

  it('stops scheduling frames and notifying listeners after stop()', () => {
    const env = setup();
    const listener = vi.fn();
    env.ticker.subscribe(listener);
    env.ticker.start();
    env.ticker.stop();
    const calls = listener.mock.calls.length;
    env.step();
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(listener.mock.calls.length).toBe(calls);
  });

  it('keeps animating after a listener throws, and other listeners still run', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = setup();
    const healthy = vi.fn();
    env.ticker.subscribe(() => {
      throw new Error('map exploded');
    });
    env.ticker.subscribe(healthy);
    env.ticker.start();
    env.step();
    env.step();
    expect(healthy).toHaveBeenCalledTimes(3);
    expect(env.frames.length).toBe(1); // the next frame is still scheduled
    expect(error).toHaveBeenCalledTimes(1); // the same failure is reported once
    env.ticker.stop();
    error.mockRestore();
  });

  it('does not leave a frame scheduled when stopped from inside a listener', () => {
    const env = setup();
    let stopNow = false;
    env.ticker.subscribe(() => {
      if (stopNow) env.ticker.stop();
    });
    env.ticker.start();
    stopNow = true;
    env.step();
    expect(env.frames).toHaveLength(0);
    const listener = vi.fn();
    env.ticker.subscribe(listener);
    env.step();
    expect(listener).not.toHaveBeenCalled();
  });

  it('reports whether the clock is trusted and deep-freezes the debug position', () => {
    const env = setup();
    env.ticker.start();
    const debug = env.debugTarget.__SANTA_STATE__;
    expect(debug?.trusted).toBe(true);
    expect(Object.isFrozen(debug?.position)).toBe(true);
    env.ticker.stop();
  });

  it('reports a failure again after it recovered and came back', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = setup();
    let fail = true;
    env.ticker.subscribe(() => {
      if (fail) throw new Error('flaky');
    });
    env.ticker.start(); // fails, reported
    env.step(); // fails again, not re-reported
    fail = false;
    env.step(); // clean frame resets
    fail = true;
    env.step(); // reported again
    expect(error).toHaveBeenCalledTimes(2);
    env.ticker.stop();
    error.mockRestore();
  });

  it('publishes nothing on refresh() before start() (time gating, FR-006)', () => {
    const env = setup();
    const listener = vi.fn();
    env.ticker.subscribe(listener);
    env.ticker.refresh();
    expect(listener).not.toHaveBeenCalled();
    expect(env.snapshots).toHaveLength(0);
    expect(env.debugTarget.__SANTA_STATE__).toBeUndefined();
    env.ticker.start();
    env.ticker.refresh();
    expect(listener).toHaveBeenCalledTimes(2);
    env.ticker.stop();
  });
});

describe('setRoute (specs/012 bringer switch)', () => {
  it("publishes the new route's state at once and uses it for later frames", () => {
    const { ticker, snapshots, step, debugTarget } = setup();
    ticker.start();
    const santa = snapshots.at(-1)!;
    const jezisek = bringerRoute(route, 'jezisek');
    ticker.setRoute(jezisek);
    const now = snapshots.at(-1)!;
    expect(snapshots).toHaveLength(2);
    expect(now).toEqual(getJourneyState(jezisek, 2026, T0));
    expect(now.lastStopIndex).not.toBe(santa.lastStopIndex);
    step();
    expect(debugTarget.__SANTA_STATE__?.lastStopIndex).toBe(now.lastStopIndex);
  });

  it('does not compute before start', () => {
    const { ticker, snapshots } = setup();
    ticker.setRoute(bringerRoute(route, 'jezisek'));
    expect(snapshots).toHaveLength(0);
  });
});

describe('frame cap (specs/019 US1)', () => {
  /** Run `frames` frames `ms` apart and count the updates (onTick runs once per update). */
  const count = (env: ReturnType<typeof setup>, frames: number, ms: number) => {
    const before = env.onTick.mock.calls.length;
    for (let i = 0; i < frames; i++) env.step(ms);
    return env.onTick.mock.calls.length - before;
  };

  it('updates at most 60 times per second on a fast display, but keeps scheduling frames', () => {
    const env = setup();
    env.ticker.start();
    const updates = count(env, 144 * 10, 1000 / 144);
    expect(updates / 10).toBeCloseTo(60, 0);
    expect(env.frames).toHaveLength(1);
    env.ticker.stop();
  });

  it('does not publish the debug state on a skipped frame', () => {
    const env = setup();
    env.ticker.start();
    env.step(16);
    const published = env.debugTarget.__SANTA_STATE__;
    env.step(4);
    expect(env.debugTarget.__SANTA_STATE__).toBe(published);
  });

  it('updates on every frame of a 60 Hz display', () => {
    const env = setup();
    env.ticker.start();
    expect(count(env, 600, 1000 / 60)).toBe(600);
    env.ticker.stop();
  });

  it('updates at most 30 times per second after setMaxFps(30), and 60 again after setMaxFps(60)', () => {
    const env = setup();
    env.ticker.start();
    env.ticker.setMaxFps(30);
    expect(count(env, 1200, 1000 / 120) / 10).toBeCloseTo(30, 0);
    env.ticker.setMaxFps(60);
    expect(count(env, 1200, 1000 / 120) / 10).toBeCloseTo(60, 0);
    env.ticker.stop();
  });

  it('uses the frame timestamp from the browser when it is given', () => {
    const env = setup();
    env.ticker.start();
    const before = env.onTick.mock.calls.length;
    // The monotonic clock does not move, the frame timestamps do (as requestAnimationFrame gives).
    for (let i = 1; i <= 120; i++) {
      const next = env.frames.shift() as unknown as { cb: (t: number) => void };
      next.cb(i * (1000 / 120));
    }
    expect(env.onTick.mock.calls.length - before).toBeCloseTo(60, -1);
    env.ticker.stop();
  });

  it('computes at once on refresh, clock and route changes regardless of the cap', () => {
    const env = setup();
    env.ticker.start();
    env.step(16);
    const before = env.onTick.mock.calls.length;
    env.ticker.refresh();
    env.ticker.setClock(createFixedClock(T0 + 5000));
    env.ticker.setRoute(bringerRoute(route, 'jezisek'));
    expect(env.onTick.mock.calls.length - before).toBe(3);
    env.ticker.stop();
  });

  it('updates at once when the page becomes visible again, and on the next frame (FR-006)', () => {
    const env = setup();
    env.ticker.start();
    env.step(16);
    const before = env.onTick.mock.calls.length;
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(env.onTick.mock.calls.length - before).toBe(1);
    env.step(1);
    expect(env.onTick.mock.calls.length - before).toBe(2);
    env.ticker.stop();
  });
});
