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
    expect(env.fetchImpl).toHaveBeenCalledWith('/test-base/api/time', { cache: 'no-store' });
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

  it('ignores normal frames over a long time (no drift-triggered resyncs)', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    const calls = env.fetchImpl.mock.calls.length;
    for (let i = 0; i < 500; i++) {
      env.advance(16, 15); // device runs 1 ms/frame faster: 500 ms total, below the threshold
      env.sync.tick();
    }
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
    env.sync.stop();
  });

  it('resyncs only when the per-tick gap exceeds 2000 ms', async () => {
    const env = setup();
    env.sync.start();
    await flush();
    const calls = env.fetchImpl.mock.calls.length;
    env.advance(2016, 16); // exactly 2000 ms ahead: no resync
    env.sync.tick();
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
    env.advance(2017, 16); // 2001 ms ahead: resync
    env.sync.tick();
    await flush();
    expect(env.fetchImpl.mock.calls.length).toBeGreaterThan(calls);
    env.sync.stop();
  });

  it('does nothing on tick() before start() or after stop()', async () => {
    const env = setup();
    env.advance(60 * 60_000, 0);
    env.sync.tick();
    await flush();
    expect(env.fetchImpl).not.toHaveBeenCalled();
  });

  it('registers one interval and one listener per event even if started twice', async () => {
    vi.useFakeTimers();
    const env = setup();
    env.sync.start();
    env.sync.start();
    await vi.advanceTimersByTimeAsync(0);
    const afterStart = env.fetchImpl.mock.calls.length;
    env.windowTarget.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(env.fetchImpl.mock.calls.length - afterStart).toBe(3); // one sync = 3 samples
    const afterFocus = env.fetchImpl.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(env.fetchImpl.mock.calls.length - afterFocus).toBe(3);
    env.sync.stop();
  });

  it('clears the interval and the visibility listener on stop()', async () => {
    vi.useFakeTimers();
    const env = setup();
    env.sync.start();
    await vi.advanceTimersByTimeAsync(0);
    env.sync.stop();
    const calls = env.fetchImpl.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    env.documentTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(env.fetchImpl.mock.calls.length).toBe(calls);
  });

  it('warns once a sync finishes untrusted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const env = setup();
    env.fetchImpl.mockImplementation(() => Promise.resolve(new Response('<html>')));
    env.sync.start();
    await flush();
    await flush();
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/time sync failed/i));
    env.sync.stop();
    warn.mockRestore();
  });

  it('notifies onSync listeners after each sync and resolves firstSync once', async () => {
    const env = setup();
    const listener = vi.fn();
    env.sync.onSync(listener);
    let first = false;
    void env.sync.firstSync.then(() => {
      first = true;
    });
    env.sync.start();
    await flush();
    expect(first).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    env.windowTarget.dispatchEvent(new Event('focus'));
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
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
