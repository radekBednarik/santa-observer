import { afterEach, describe, expect, it } from 'vitest';
import type { JourneyState, PreviewClock } from '@santa/core';
import { useAppStore, type AppState } from '../app/store.ts';
import { closedBy, holdNow, tourActive } from './useLandmarkTour.ts';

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

describe('what the visitor closed', () => {
  const none = { ...watching, selectedLandmark: null };
  it('is the landmark, or null for something else', () => {
    expect(closedBy(none, { ...none, selectedLandmark: 'a' })).toBe('a');
    expect(closedBy(none, { ...none, selectedStopIndex: 0 })).toBeNull();
    expect(closedBy(none, { ...none, locationPanelOpen: true })).toBeNull();
  });

  it('is nothing when something else took its place or nothing was open', () => {
    expect(closedBy({ ...none, selectedStopIndex: 0 }, { ...none, selectedLandmark: 'a' })).toBe(
      undefined,
    );
    expect(closedBy({ ...none, selectedLandmark: 'b' }, { ...none, selectedLandmark: 'a' })).toBe(
      undefined,
    );
    expect(closedBy(none, none)).toBe(undefined);
  });
});

describe('holding the tour (FR-014)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('while focus is inside the tile, and entirely while a dialog is open', () => {
    document.body.innerHTML =
      '<section class="landmark-card"><button>x</button></section><dialog></dialog>';
    expect(holdNow()).toBe('none');
    document.querySelector('button')?.focus();
    expect(holdNow()).toBe('reading');
    document.querySelector('dialog')?.setAttribute('open', '');
    expect(holdNow()).toBe('blocked');
  });
});
