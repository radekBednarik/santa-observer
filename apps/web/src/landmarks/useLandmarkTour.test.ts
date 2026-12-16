import { describe, expect, it } from 'vitest';
import type { JourneyState, PreviewClock } from '@santa/core';
import { useAppStore, type AppState } from '../app/store.ts';
import { tourActive } from './useLandmarkTour.ts';

const phase = (p: JourneyState['phase']) => ({ phase: p }) as JourneyState;
const preview = (speed: number) => ({ speed }) as PreviewClock;
const watching: AppState = {
  ...useAppStore.getState(),
  view: '3d',
  follow: true,
  snapshot: phase('in-flight'),
};

describe('when landmark tiles open by themselves (specs/022)', () => {
  it('while following the travelling gift-bringer on the globe', () => {
    expect(tourActive(watching, false)).toBe(true);
    expect(tourActive({ ...watching, snapshot: phase('at-stop') }, false)).toBe(true);
    expect(tourActive({ ...watching, previewClock: preview(60) }, false)).toBe(true);
  });

  it.each([
    ['switched off', { autoLandmarks: false }],
    ['on the 2D map', { view: '2d' }],
    ['not following', { follow: false }],
    ['before departure', { snapshot: phase('pre-departure') }],
    ['after the return', { snapshot: phase('returned') }],
    ['before the first state', { snapshot: null }],
    ['in a 600x preview', { previewClock: preview(600) }],
  ] as [string, Partial<AppState>][])('not %s', (_, change) => {
    expect(tourActive({ ...watching, ...change }, false)).toBe(false);
  });

  it('not in the phone layout (FR-015)', () => {
    expect(tourActive(watching, true)).toBe(false);
  });
});
