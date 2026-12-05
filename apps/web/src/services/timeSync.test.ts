import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTimeSync } from './timeSync.ts';

const SERVER = Date.parse('2026-12-24T22:30:00.000Z');

function setup() {
  let device = SERVER + 5 * 3_600_000; // device clock 5 h wrong
  let mono = 0;
  const fetchImpl = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify({ serverTimeMs: SERVER + mono }))),
  );
  const windowTarget = new EventTarget();
  const documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const sync = createTimeSync({
    fetchImpl,
    deviceNow: () => device,
    monotonicNow: () => mono,
    windowTarget,
    documentTarget,
  });
  return {
    sync,
    fetchImpl,
    windowTarget,
    documentTarget,
    advance(deviceMs: number, monoMs = deviceMs) {
      device += deviceMs;
      mono += monoMs;
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe('createTimeSync', () => {
  it('syncs on start and shows server time despite a wrong device clock', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    expect(env.fetchImpl).toHaveBeenCalledWith('/api/time', { cache: 'no-store' });
    expect(env.sync.clock.isTrusted).toBe(true);
    expect(env.sync.clock.now()).toBe(SERVER);
    env.sync.stop();
  });

  it.each(['pageshow', 'focus', 'online'])('resyncs on window %s', async (type) => {
    const env = setup();
    env.sync.start();
    await flush();
    const calls = env.fetchImpl.mock.calls.length;
    env.windowTarget.dispatchEvent(new Event(type));
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBeGreaterThan(calls);
    env.sync.stop();
  });

  it('resyncs when the document becomes visible, not when it is hidden', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    const calls = env.fetchImpl.mock.calls.length;
    env.documentTarget.visibilityState = 'hidden';
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
    env.documentTarget.visibilityState = 'visible';
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBeGreaterThan(calls);
    env.sync.stop();
  });

  it('resyncs every 10 minutes', async () => {
    vi.useFakeTimers();
    const env = setup();
    env.sync.start();
    await vi.advanceTimersByTimeAsync(0);
    const calls = env.fetchImpl.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(env.fetchImpl.mock.calls.length).toBeGreaterThan(calls);
    env.sync.stop();
  });

  it('detects a device sleep (device time jumps ahead of monotonic time) and resyncs', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    const calls = env.fetchImpl.mock.calls.length;
    env.advance(16, 16);
    env.sync.tick();
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
    env.advance(30 * 60_000, 16); // slept 30 min, monotonic clock stalled
    env.sync.tick();
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBeGreaterThan(calls);
    env.sync.stop();
  });

  it('stops listening after stop()', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    env.sync.stop();
    const calls = env.fetchImpl.mock.calls.length;
    env.windowTarget.dispatchEvent(new Event('focus'));
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
  });
});
