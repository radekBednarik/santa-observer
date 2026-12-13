import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { arrivalUtc, departFromStopUtc, getJourneyState, parseRoute } from '@santa/core';
import { createMapUpdater, type MapSink } from './updateMap.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;

function setup(animate = true) {
  let mono = 0;
  const calls = {
    santa: 0,
    travelled: 0,
    head: 0,
    visited: [] as [number, boolean][],
    next: [] as [number, boolean][],
    popping: [] as [number, boolean][],
    pops: [] as number[][],
  };
  const sink: MapSink = {
    setSanta: () => calls.santa++,
    setTravelled: () => calls.travelled++,
    setTravelledHead: () => calls.head++,
    setVisited: (i, v) => calls.visited.push([i, v]),
    setNext: (i, v) => calls.next.push([i, v]),
    setPopping: (i, v) => calls.popping.push([i, v]),
    setPops: (collection) =>
      calls.pops.push(collection.features.map((feature) => feature.properties.index)),
  };
  const updater = createMapUpdater({
    route,
    sink,
    projection: () => 'mercator',
    monotonicNow: () => mono,
    animate: () => animate,
  });
  const frame = (t: number, advanceMs = 16) => {
    mono += advanceMs;
    updater.update(getJourneyState(route, Y, t), t);
  };
  return { updater, calls, frame };
}

// Mid-leg between stops 100 and 101.
const legStart = departFromStopUtc(route, Y, 100);
const legEnd = arrivalUtc(route, Y, 101);
const mid = (legStart + legEnd) / 2;

describe('gift pops (specs/011 FR-005)', () => {
  const beforeArrival = arrivalUtc(route, Y, 101) - 1000;
  const afterArrival = arrivalUtc(route, Y, 101) + 1;

  it('pops the gift of a city Santa just reached, then settles it', () => {
    const env = setup();
    env.frame(beforeArrival);
    expect(env.calls.popping).toEqual([]);
    env.frame(afterArrival);
    expect(env.calls.popping).toEqual([[101, true]]);
    expect(env.calls.pops.at(-1)).toEqual([101]);
    expect(env.updater.pops().map((p) => p.stopIndex)).toEqual([101]);
    env.frame(afterArrival + 100, 400);
    expect(env.calls.pops.at(-1)).toEqual([101]);
    env.frame(afterArrival + 200, 400);
    expect(env.calls.popping.at(-1)).toEqual([101, false]);
    expect(env.calls.pops.at(-1)).toEqual([]);
    const sent = env.calls.pops.length;
    env.frame(afterArrival + 300);
    expect(env.calls.pops).toHaveLength(sent); // nothing re-sent once empty
    expect(env.updater.pops()).toEqual([]);
  });

  it('does not pop after a time jump over many arrivals', () => {
    const env = setup();
    env.frame(mid);
    env.frame(arrivalUtc(route, Y, 150) + 1);
    expect(env.calls.popping).toEqual([]);
  });

  it('does not pop when animations are off', () => {
    const env = setup(false);
    env.frame(beforeArrival);
    env.frame(afterArrival);
    expect(env.calls.popping).toEqual([]);
  });
});

describe('createMapUpdater', () => {
  it('marks the next stop, and moves the mark when Santa reaches it (FR-007)', () => {
    const env = setup();
    env.frame(mid);
    expect(env.calls.next).toEqual([[101, true]]);
    env.frame(mid + 1000);
    expect(env.calls.next).toHaveLength(1); // unchanged: nothing re-sent
    env.frame(arrivalUtc(route, Y, 101) + 1);
    expect(env.calls.next.slice(1)).toEqual([
      [101, false],
      [102, true],
    ]);
  });

  it('draws the path with the current step size (T074 low quality)', () => {
    let stepKm = 100;
    const points: number[] = [];
    const updater = createMapUpdater({
      route,
      projection: () => 'mercator',
      pathStepKm: () => stepKm,
      sink: {
        setSanta: () => undefined,
        setTravelled: (feature) => points.push(feature.geometry.coordinates.length),
        setTravelledHead: () => undefined,
        setVisited: () => undefined,
        setNext: () => undefined,
        setPopping: () => undefined,
        setPops: () => undefined,
      },
    });
    updater.update(getJourneyState(route, Y, mid), mid);
    stepKm = 300;
    updater.invalidate();
    updater.update(getJourneyState(route, Y, mid), mid);
    expect(points[1]).toBeLessThan((points[0] ?? 0) / 2);
  });

  it('initialises every stop flag on the first frame', () => {
    const env = setup();
    env.frame(mid);
    expect(env.calls.visited).toHaveLength(route.stops.length);
    expect(env.calls.visited.filter(([, v]) => v)).toHaveLength(101);
  });

  it('moves Santa every frame but redraws the current leg at most 4 times per second', () => {
    const env = setup();
    for (let i = 0; i < 60; i++) env.frame(mid + i * 16); // ~1 s within one leg
    expect(env.calls.santa).toBe(60);
    expect(env.calls.head).toBeGreaterThanOrEqual(3);
    expect(env.calls.head).toBeLessThanOrEqual(5);
  });

  it('draws the flown legs once while Santa flies one leg (specs/019 FR-008)', () => {
    const env = setup();
    // 600 path ticks spread over the flight from stop 100 to stop 101.
    for (let i = 0; i < 600; i++)
      env.frame(legStart + (legEnd - legStart) * (0.05 + (0.9 * i) / 599), 300);
    expect(env.calls.travelled).toBe(1);
    expect(env.calls.head).toBeGreaterThan(100);
  });

  it('redraws both parts immediately when the leg changes', () => {
    const env = setup();
    env.frame(legEnd - 10);
    const before = { flown: env.calls.travelled, head: env.calls.head };
    env.frame(legEnd, 1); // arrival 1 ms later: new leg
    expect(env.calls.travelled).toBe(before.flown + 1);
    expect(env.calls.head).toBe(before.head + 1);
  });

  it('redraws the flown legs when time moves backwards over a stop', () => {
    const env = setup();
    env.frame(arrivalUtc(route, Y, 103));
    const before = env.calls.travelled;
    env.frame(mid, 1000);
    expect(env.calls.travelled).toBe(before + 1);
  });

  it('redraws the flown legs when the step size or the projection changes', () => {
    let stepKm = 100;
    let projection: 'mercator' | 'globe' = 'mercator';
    let flown = 0;
    let mono = 0;
    const updater = createMapUpdater({
      route,
      projection: () => projection,
      pathStepKm: () => stepKm,
      // Each update a path tick later: only the key decides whether the flown legs are redrawn.
      monotonicNow: () => (mono += 300),
      sink: {
        setSanta: () => undefined,
        setTravelled: () => flown++,
        setTravelledHead: () => undefined,
        setVisited: () => undefined,
        setNext: () => undefined,
        setPopping: () => undefined,
        setPops: () => undefined,
      },
    });
    const state = getJourneyState(route, Y, mid);
    updater.update(state, mid);
    updater.update(state, mid);
    expect(flown).toBe(1);
    stepKm = 300;
    updater.update(state, mid);
    expect(flown).toBe(2);
    projection = 'globe';
    updater.update(state, mid);
    expect(flown).toBe(3);
  });

  it('flags only newly visited stops, and unflags them when time moves backwards', () => {
    const env = setup();
    env.frame(mid);
    env.calls.visited.length = 0;
    env.frame(arrivalUtc(route, Y, 103));
    expect(env.calls.visited).toEqual([
      [101, true],
      [102, true],
      [103, true],
    ]);
    env.calls.visited.length = 0;
    env.frame(mid);
    expect(env.calls.visited).toEqual([
      [101, false],
      [102, false],
      [103, false],
    ]);
  });

  it('redraws everything after invalidate()', () => {
    const env = setup();
    env.frame(mid);
    env.calls.visited.length = 0;
    const before = { flown: env.calls.travelled, head: env.calls.head };
    env.updater.invalidate();
    env.frame(mid + 16);
    expect(env.calls.travelled).toBe(before.flown + 1);
    expect(env.calls.head).toBe(before.head + 1);
    expect(env.calls.visited).toHaveLength(route.stops.length);
  });
});

describe('next-stop mark across phases (T082)', () => {
  it('marks stop 0 before departure, re-sends on invalidate, follows time backwards, clears at the end', () => {
    const env = setup();
    const before = departFromStopUtc(route, Y, 0) - 86_400_000;
    env.frame(before);
    expect(env.calls.next).toEqual([[0, true]]);
    const sentBefore = env.calls.next.length;
    env.updater.invalidate();
    env.frame(before + 1000);
    expect(env.calls.next.slice(sentBefore)).toEqual([[0, true]]);
    env.frame(mid); // forward jump
    expect(env.calls.next.slice(-2)).toEqual([
      [0, false],
      [101, true],
    ]);
    env.frame(arrivalUtc(route, Y, 6) + 1); // backwards (preview restart)
    expect(env.calls.next.slice(-2)).toEqual([
      [101, false],
      [7, true],
    ]);
    const last = route.stops.length - 1;
    env.frame(departFromStopUtc(route, Y, last) + 1000); // flying home
    expect(env.calls.next.at(-1)).toEqual([7, false]);
    const sent = env.calls.next.length;
    env.frame(departFromStopUtc(route, Y, last) + 2000);
    expect(env.calls.next).toHaveLength(sent);
  });
});
