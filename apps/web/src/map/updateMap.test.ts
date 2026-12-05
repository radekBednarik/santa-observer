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

function setup() {
  let mono = 0;
  const calls = {
    santa: 0,
    travelled: 0,
    visited: [] as [number, boolean][],
    next: [] as [number, boolean][],
  };
  const sink: MapSink = {
    setSanta: () => calls.santa++,
    setTravelled: () => calls.travelled++,
    setVisited: (i, v) => calls.visited.push([i, v]),
    setNext: (i, v) => calls.next.push([i, v]),
  };
  const updater = createMapUpdater({
    route,
    sink,
    projection: () => 'mercator',
    monotonicNow: () => mono,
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
        setVisited: () => undefined,
        setNext: () => undefined,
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

  it('moves Santa every frame but redraws the path at most 4 times per second', () => {
    const env = setup();
    for (let i = 0; i < 60; i++) env.frame(mid + i * 16); // ~1 s within one leg
    expect(env.calls.santa).toBe(60);
    expect(env.calls.travelled).toBeGreaterThanOrEqual(3);
    expect(env.calls.travelled).toBeLessThanOrEqual(5);
  });

  it('redraws the path immediately when the leg changes', () => {
    const env = setup();
    env.frame(legEnd - 10);
    const before = env.calls.travelled;
    env.frame(legEnd, 1); // arrival 1 ms later: new leg
    expect(env.calls.travelled).toBe(before + 1);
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
    const before = env.calls.travelled;
    env.updater.invalidate();
    env.frame(mid + 16);
    expect(env.calls.travelled).toBe(before + 1);
    expect(env.calls.visited).toHaveLength(route.stops.length);
  });
});
