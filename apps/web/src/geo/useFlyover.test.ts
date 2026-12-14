import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  createFlyoverIndex,
  departFromStopUtc,
  flyoverText,
  getJourneyState,
  parsePlaces,
  parseRoute,
  refreshmentTimes,
} from '@santa/core';
import { flyoverFor } from './useFlyover.ts';

const read = (file: string): unknown =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../../packages/route-data/data', file), 'utf8'),
  );
const route = parseRoute(read('route.json'));
const data = parsePlaces(read('places.json'));
const places = { data, index: createFlyoverIndex(data) };
const Y = 2026;

describe('flyoverFor', () => {
  it('names what lies below while flying', () => {
    const state = getJourneyState(route, Y, departFromStopUtc(route, Y, 100) + 5 * 60_000);
    expect(state.phase).toBe('in-flight');
    expect(state.flight.altitudeM).toBeGreaterThan(0);
    expect(flyoverFor(state, places)).toBe(flyoverText(places.index, state.position));
  });

  it('says nothing on the ground: delivering, before departure, after return', () => {
    expect(flyoverFor(getJourneyState(route, Y, arrivalUtc(route, Y, 42) + 1000), places)).toBe(
      null,
    );
    expect(flyoverFor(getJourneyState(route, Y, 0), places)).toBe(null);
    expect(flyoverFor(getJourneyState(route, Y, Date.UTC(Y + 1, 0, 1)), places)).toBe(null);
  });

  it('says nothing while standing at a pit stop', () => {
    const pit = refreshmentTimes(route, Y).find((r) => r.kind === 'pit-stop');
    expect(pit).toBeDefined();
    const middle = ((pit?.startUtc ?? 0) + (pit?.endUtc ?? 0)) / 2;
    const state = getJourneyState(route, Y, middle);
    expect(state.flight.altitudeM).toBe(0);
    expect(flyoverFor(state, places)).toBe(null);
  });

  it('says nothing until the place data is there, or when it failed', () => {
    const state = getJourneyState(route, Y, departFromStopUtc(route, Y, 100) + 5 * 60_000);
    expect(flyoverFor(state, 'loading')).toBe(null);
    expect(flyoverFor(state, 'failed')).toBe(null);
    expect(flyoverFor(null, places)).toBe(null);
  });
});
