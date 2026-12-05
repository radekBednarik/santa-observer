import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { greatCircleDistanceKm, parseRoute } from '@santa/core';
import { createGeolocation } from './geolocation.ts';
import { initialAppState, useAppStore } from '../app/store.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const prague = route.stops.findIndex((s) => s.name === 'Prague');
const visitor = { latitude: 50.1, longitude: 14.5 }; // a few km from Prague

type Success = (p: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (e: {
  code: number;
  PERMISSION_DENIED: 1;
  POSITION_UNAVAILABLE: 2;
  TIMEOUT: 3;
}) => void;

function fakeGeolocation(outcome: 'ok' | 1 | 2 | 3) {
  const getCurrentPosition = vi.fn((ok: Success, fail: Failure, _options?: PositionOptions) => {
    if (outcome === 'ok') ok({ coords: visitor });
    else fail({ code: outcome, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
  });
  return { geolocation: { getCurrentPosition } as unknown as Geolocation, getCurrentPosition };
}

/** Everything currently in localStorage, as one string. */
function storedText(): string {
  const values: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key !== null) values.push(`${key}=${localStorage.getItem(key) ?? ''}`);
  }
  return values.join(' ');
}

afterEach(() => {
  localStorage.clear();
  useAppStore.setState(initialAppState);
});

describe('createGeolocation', () => {
  it('does not ask for the position until requestArea() is called', () => {
    const { geolocation, getCurrentPosition } = fakeGeolocation('ok');
    createGeolocation({ route, geolocation });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('asks for a coarse, cached position with a timeout', async () => {
    const { geolocation, getCurrentPosition } = fakeGeolocation('ok');
    await createGeolocation({ route, geolocation }).requestArea();
    expect(getCurrentPosition.mock.calls[0]?.[2]).toEqual({
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 3600000,
    });
  });

  it('returns the nearest stop and the distance to it, not the coordinates', async () => {
    const result = await createGeolocation({
      route,
      geolocation: fakeGeolocation('ok').geolocation,
    }).requestArea();
    expect(result).toEqual({
      ok: true,
      stopIndex: prague,
      distanceKm: greatCircleDistanceKm(
        { lat: visitor.latitude, lon: visitor.longitude },
        route.stops[prague]!,
      ),
    });
    expect(Object.keys(result)).not.toContain('coords');
  });

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ] as const)('maps geolocation error %i to %s', async (code, reason) => {
    const result = await createGeolocation({
      route,
      geolocation: fakeGeolocation(code).geolocation,
    }).requestArea();
    expect(result).toEqual({ ok: false, reason });
  });

  it('reports unsupported when the browser has no geolocation', async () => {
    const result = await createGeolocation({ route, geolocation: undefined }).requestArea();
    expect(result).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('persists only the chosen stop id, never coordinates (FR-030)', async () => {
    useAppStore.setState({ route, webgl2Supported: true });
    const result = await createGeolocation({
      route,
      geolocation: fakeGeolocation('ok').geolocation,
    }).requestArea();
    if (!result.ok) throw new Error('expected a result');
    useAppStore.getState().setArea(result.stopIndex);
    const stored = storedText();
    expect(stored).toContain(route.stops[prague]!.id);
    expect(stored).not.toContain(String(visitor.latitude));
    expect(stored).not.toContain(String(visitor.longitude));
  });

  it('resolves unavailable when getCurrentPosition throws (e.g. permissions policy)', async () => {
    const geolocation = {
      getCurrentPosition: () => {
        throw new Error('blocked');
      },
    } as unknown as Geolocation;
    await expect(createGeolocation({ route, geolocation }).requestArea()).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('gives up with a timeout if the browser never answers (ignored prompt)', async () => {
    vi.useFakeTimers();
    let late: Success | undefined;
    const geolocation = {
      getCurrentPosition: (ok: Success) => {
        late = ok;
      },
    } as unknown as Geolocation;
    const pending = createGeolocation({ route, geolocation, requestTimeoutMs: 1000 }).requestArea();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toEqual({ ok: false, reason: 'timeout' });
    late?.({ coords: visitor }); // a late answer is ignored
    vi.useRealTimers();
  });
});
