import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixedClock } from './fixed.ts';
import { createTrustedClock } from './trusted.ts';

const SERVER_NOW = Date.parse('2026-12-24T22:30:00.000Z');
const DAY = 86_400_000;

/** One scripted request: delay before the server stamps its time (up) and after (down). */
type Leg = { up: number; down: number } | 'fail';

/**
 * Fake environment: a monotonic counter (ms), a device wall clock that can be wrong, and a
 * server whose responses take scripted network delays. A number is a symmetric round trip;
 * `{ up, down }` is asymmetric, which makes `server + rtt/2` wrong by (down - up) / 2.
 */
function fakeEnvironment(rtts: (number | Leg)[], deviceSkew = 0) {
  let mono = 1_000;
  let trueUtc = SERVER_NOW;
  let call = 0;
  const advance = (ms: number) => {
    mono += ms;
    trueUtc += ms;
  };
  return {
    advance,
    monotonicNow: () => mono,
    deviceNow: () => trueUtc + deviceSkew,
    trueNow: () => trueUtc,
    calls: () => call,
    fetchServerTime: async () => {
      const script = rtts[call++ % rtts.length];
      await Promise.resolve();
      if (script === 'fail' || script === undefined) {
        advance(50);
        throw new Error('network down');
      }
      const { up, down } =
        typeof script === 'number' ? { up: script / 2, down: script / 2 } : script;
      advance(up);
      const server = trueUtc;
      advance(down);
      return server;
    },
  };
}

describe('createFixedClock', () => {
  it('always returns its instant', () => {
    const clock = createFixedClock(SERVER_NOW);
    expect(clock.now()).toBe(SERVER_NOW);
    expect(clock.now()).toBe(SERVER_NOW);
  });
});

describe('createTrustedClock', () => {
  it('uses the device clock and is untrusted before the first sync', () => {
    const env = fakeEnvironment([10], 5_000);
    const clock = createTrustedClock(env);
    expect(clock.isTrusted).toBe(false);
    expect(clock.now()).toBe(env.deviceNow());
  });

  it('takes 3 samples and uses the one with the lowest round-trip time', async () => {
    // Slow samples are badly asymmetric (estimates off by -350 ms and +400 ms); the fastest one,
    // in the middle so neither first-wins nor last-wins passes, is symmetric and exact.
    const env = fakeEnvironment([
      { up: 800, down: 100 },
      { up: 10, down: 10 },
      { up: 50, down: 850 },
    ]);
    const clock = createTrustedClock(env);
    await clock.sync();
    expect(env.calls()).toBe(3);
    expect(clock.isTrusted).toBe(true);
    expect(clock.now()).toBe(env.trueNow());
  });

  it('applies offset = server + rtt/2 - deviceNow for the best sample', async () => {
    let mono = 0;
    const clock = createTrustedClock({
      monotonicNow: () => mono,
      deviceNow: () => 12_345, // ignored once synced
      fetchServerTime: async () => {
        await Promise.resolve();
        mono += 100; // rtt 100 ms; the server stamps its time at the end of the round trip
        return SERVER_NOW + mono;
      },
    });
    await clock.sync();
    // Best sample (the first, all equal): server = SERVER_NOW + 100 at mono 100, so the anchor
    // is server + rtt/2 = SERVER_NOW + 150. Two more samples advance mono to 300.
    expect(clock.now()).toBe(SERVER_NOW + 150 + (300 - 100));
  });

  it.each([DAY, -DAY])(
    'shows server time even when the device clock is off by %i ms',
    async (skew) => {
      const env = fakeEnvironment([30, 30, 30], skew);
      const clock = createTrustedClock(env);
      await clock.sync();
      expect(Math.abs(clock.now() - env.trueNow())).toBeLessThanOrEqual(15);
    },
  );

  it('advances with the monotonic clock between syncs, ignoring device clock jumps', async () => {
    const env = fakeEnvironment([20, 20, 20]);
    let deviceJump = 0;
    const clock = createTrustedClock({ ...env, deviceNow: () => env.deviceNow() + deviceJump });
    await clock.sync();
    const before = clock.now();
    env.advance(5_000);
    deviceJump = 3 * DAY;
    expect(clock.now() - before).toBe(5_000);
  });

  it('falls back to the device clock and stays untrusted when every sample fails', async () => {
    const env = fakeEnvironment(['fail'], 7_000);
    const clock = createTrustedClock(env);
    await expect(clock.sync()).resolves.toBeUndefined();
    expect(clock.isTrusted).toBe(false);
    expect(clock.now()).toBe(env.deviceNow());
  });

  it('uses the successful samples when only some fail', async () => {
    const env = fakeEnvironment(['fail', 40, 'fail']);
    const clock = createTrustedClock(env);
    await clock.sync();
    expect(clock.isTrusted).toBe(true);
    expect(Math.abs(clock.now() - env.trueNow())).toBeLessThanOrEqual(20);
  });

  it('becomes trusted after a later successful sync', async () => {
    const rtts: (number | 'fail')[] = ['fail', 'fail', 'fail'];
    const env = fakeEnvironment(rtts, DAY);
    const clock = createTrustedClock(env);
    await clock.sync();
    expect(clock.isTrusted).toBe(false);
    rtts.splice(0, 3, 25, 25, 25);
    await clock.sync();
    expect(clock.isTrusted).toBe(true);
    expect(Math.abs(clock.now() - env.trueNow())).toBeLessThanOrEqual(13);
  });

  it('keeps the last trusted anchor if a later sync fails', async () => {
    const rtts: (number | 'fail')[] = [20, 20, 20];
    const env = fakeEnvironment(rtts, DAY);
    const clock = createTrustedClock(env);
    await clock.sync();
    rtts.splice(0, 3, 'fail', 'fail', 'fail');
    await clock.sync();
    expect(clock.isTrusted).toBe(true);
    expect(Math.abs(clock.now() - env.trueNow())).toBeLessThanOrEqual(10);
  });

  it('shares one in-flight sync between concurrent callers', async () => {
    const env = fakeEnvironment([20, 20, 20]);
    const clock = createTrustedClock(env);
    await Promise.all([clock.sync(), clock.sync()]);
    expect(env.calls()).toBe(3);
  });

  describe('robustness', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('times out a hung request so later syncs still work', async () => {
      vi.useFakeTimers();
      let hang = true;
      const env = fakeEnvironment([20]);
      const clock = createTrustedClock({
        ...env,
        sampleTimeoutMs: 1_000,
        fetchServerTime: () =>
          hang ? new Promise<number>(() => undefined) : env.fetchServerTime(),
      });
      const first = clock.sync();
      await vi.advanceTimersByTimeAsync(3 * 1_000);
      await expect(first).resolves.toBeUndefined();
      expect(clock.isTrusted).toBe(false);

      hang = false;
      await clock.sync();
      expect(clock.isTrusted).toBe(true);
    });

    it.each([
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['Unix seconds', 1_798_150_000],
      ['zero', 0],
      ['far future', Date.UTC(2200, 0, 1)],
    ])('ignores an implausible server value (%s)', async (_label, value) => {
      const clock = createTrustedClock({
        deviceNow: () => SERVER_NOW,
        monotonicNow: () => 0,
        fetchServerTime: () => Promise.resolve(value),
      });
      await clock.sync();
      expect(clock.isTrusted).toBe(false);
      expect(clock.now()).toBe(SERVER_NOW);
    });
  });
});
