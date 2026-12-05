import { describe, expect, it, vi } from 'vitest';
import {
  createFixedClock,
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
  const documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const debugTarget: { __SANTA_STATE__?: SantaDebugState } = {};
  const onTick = vi.fn();
  const ticker = createTicker({
    route,
    clock,
    onSnapshot: (s) => snapshots.push(s),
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
  return { ticker, snapshots, step, documentTarget, debugTarget, onTick, frames };
}

describe('createTicker', () => {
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

  it('publishes a snapshot immediately and then at most once per second', () => {
    const env = setup();
    env.ticker.start();
    expect(env.snapshots).toHaveLength(1);
    for (let i = 0; i < 60; i++) env.step(16); // ~960 ms
    expect(env.snapshots).toHaveLength(1);
    env.step(50); // crosses 1 s
    expect(env.snapshots).toHaveLength(2);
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
