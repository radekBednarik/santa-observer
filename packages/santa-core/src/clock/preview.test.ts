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

describe('createPreviewClock start options (specs/012 switching bringers)', () => {
  const make = (extra: { atUtc?: number; speed?: 1 | 60 | 600; paused?: boolean }) => {
    let real = 5_000;
    const clock = createPreviewClock({
      startUtc: START,
      endUtc: END,
      realNow: () => real,
      ...extra,
    });
    return { clock, advance: (ms: number) => (real += ms) };
  };

  it('starts at atUtc with the given speed', () => {
    const { clock, advance } = make({ atUtc: START + 3_600_000, speed: 600 });
    expect(clock.now()).toBe(START + 3_600_000);
    expect(clock.speed).toBe(600);
    advance(1000);
    expect(clock.now()).toBe(START + 3_600_000 + 600_000);
  });

  it('clamps atUtc into the night', () => {
    expect(make({ atUtc: START - 1 }).clock.now()).toBe(START);
    expect(make({ atUtc: END + 1 }).clock.now()).toBe(END);
  });

  it('can start paused, and play from there', () => {
    const { clock, advance } = make({ atUtc: START + 1000, paused: true });
    expect(clock.status).toBe('paused');
    advance(10_000);
    expect(clock.now()).toBe(START + 1000);
    clock.play();
    advance(1000);
    expect(clock.now()).toBe(START + 1000 + 60_000);
  });

  it('keeps the defaults without options', () => {
    const { clock } = make({});
    expect(clock.now()).toBe(START);
    expect(clock.speed).toBe(60);
    expect(clock.status).toBe('playing');
  });
});
