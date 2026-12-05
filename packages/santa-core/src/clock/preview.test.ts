import { describe, expect, it } from 'vitest';
import { createPreviewClock, PREVIEW_SPEEDS } from './preview.ts';
import { createFixedClock } from './fixed.ts';
import { parseRoute } from '../route/parse.ts';
import { departureUtc, returnUtc } from '../route/times.ts';
import { getJourneyState } from '../journey/state.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const route = parseRoute(buildRouteFixture());
const START = departureUtc(route, 2026);
const END = returnUtc(route, 2026);

function setup() {
  let real = 1_000_000;
  const clock = createPreviewClock({ startUtc: START, endUtc: END, realNow: () => real });
  return {
    clock,
    advance: (ms: number) => {
      real += ms;
    },
  };
}

describe('createPreviewClock', () => {
  it('starts playing at startUtc at 60x, with speeds 1, 60 and 600', () => {
    const env = setup();
    expect(PREVIEW_SPEEDS).toEqual([1, 60, 600]);
    expect(env.clock.now()).toBe(START);
    expect(env.clock.speed).toBe(60);
    expect(env.clock.status).toBe('playing');
    env.advance(1000);
    expect(env.clock.now()).toBe(START + 60_000);
  });

  it('re-anchors on a speed change, so journey time does not jump', () => {
    const env = setup();
    env.advance(1000); // +60 s journey
    env.clock.setSpeed(600);
    expect(env.clock.now()).toBe(START + 60_000);
    env.advance(1000); // +600 s journey
    expect(env.clock.now()).toBe(START + 660_000);
    env.clock.setSpeed(1);
    env.advance(1000);
    expect(env.clock.now()).toBe(START + 661_000);
  });

  it('pauses, resumes and restarts', () => {
    const env = setup();
    env.advance(1000);
    env.clock.pause();
    expect(env.clock.status).toBe('paused');
    env.advance(10_000);
    expect(env.clock.now()).toBe(START + 60_000);
    env.clock.play();
    env.advance(1000);
    expect(env.clock.now()).toBe(START + 120_000);
    env.clock.restart();
    expect(env.clock.now()).toBe(START);
    expect(env.clock.status).toBe('playing');
  });

  it('changes speed while paused without moving time, and stays paused', () => {
    const env = setup();
    env.advance(1000);
    env.clock.pause();
    env.clock.setSpeed(600);
    expect(env.clock.status).toBe('paused');
    env.advance(5000);
    expect(env.clock.now()).toBe(START + 60_000);
    env.clock.play();
    env.advance(1000);
    expect(env.clock.now()).toBe(START + 660_000);
  });

  it('stops at endUtc with status "ended"', () => {
    const env = setup();
    env.clock.setSpeed(600);
    env.advance((END - START) / 600 + 5_000);
    expect(env.clock.now()).toBe(END);
    expect(env.clock.status).toBe('ended');
    env.advance(60_000);
    expect(env.clock.now()).toBe(END);
  });

  it('can play again after ending only via restart', () => {
    const env = setup();
    env.clock.setSpeed(600);
    env.advance(END - START);
    env.clock.play();
    expect(env.clock.now()).toBe(END);
    env.clock.restart();
    expect(env.clock.now()).toBe(START);
  });

  it('gives the same journey state as live at the same journey time (FR-024)', () => {
    const env = setup();
    for (let i = 0; i < 20; i++) {
      env.advance(37_123);
      const t = env.clock.now();
      expect(getJourneyState(route, 2026, t)).toEqual(
        getJourneyState(route, 2026, createFixedClock(t).now()),
      );
    }
  });
});
