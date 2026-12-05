import { describe, expect, it } from 'vitest';
import { createFixedClock } from './fixed.ts';
import { createTrustedClock } from './trusted.ts';

const SERVER_NOW = Date.parse('2026-12-24T22:30:00.000Z');
const DAY = 86_400_000;

/**
 * Fake environment: a monotonic counter (ms), a device wall clock that can be wrong, and a
 * server whose responses take a scripted round-trip time. The server time is read halfway
 * through the round trip, so the true offset estimate is `server + rtt/2`.
 */
function fakeEnvironment(rtts: (number | 'fail')[], deviceSkew = 0) {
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
      const rtt = rtts[call++ % rtts.length];
      await Promise.resolve();
      if (rtt === 'fail' || rtt === undefined) {
        advance(50);
        throw new Error('network down');
      }
      advance(rtt / 2);
      const server = trueUtc;
      advance(rtt / 2);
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
    // Asymmetric delays make the slow samples wrong by up to rtt/2; the fastest wins.
    const env = fakeEnvironment([400, 20, 900]);
    const clock = createTrustedClock(env);
    await clock.sync();
    expect(env.calls()).toBe(3);
    expect(clock.isTrusted).toBe(true);
    // Exact for symmetric delays: estimate = server + rtt/2 at the end of the fastest sample.
    expect(Math.abs(clock.now() - env.trueNow())).toBeLessThanOrEqual(10);
  });

  it('applies offset = server + rtt/2 - deviceNow for the best sample', async () => {
    let mono = 0;
    const clock = createTrustedClock({
      monotonicNow: () => mono,
      deviceNow: () => 0,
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
});
