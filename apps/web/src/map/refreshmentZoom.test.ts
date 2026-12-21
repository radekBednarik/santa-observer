import { describe, expect, it } from 'vitest';
import { NO_ENCOUNTER, NO_REFRESHMENT, type CurrentEncounter } from '@santa/core';
import {
  closeUpOf,
  createRefreshmentZoom,
  ZOOM_IN_LEVELS,
  type CloseUp,
} from './refreshmentZoom.ts';

const drop = (endUtc: number, index = 0): CloseUp => ({ key: `r${String(index)}`, endUtc });
const frame = (over: Partial<Parameters<ReturnType<typeof createRefreshmentZoom>['step']>[0]>) => ({
  active: true,
  reduced: false,
  current: null,
  nowUtc: 0,
  zoom: 5,
  maxZoom: 20,
  dtMs: 100,
  ...over,
});

/** Run frames of 100 ms until the controller stops changing the zoom. */
function settle(
  zoomer: ReturnType<typeof createRefreshmentZoom>,
  over: Partial<Parameters<ReturnType<typeof createRefreshmentZoom>['step']>[0]>,
  zoom: number,
  frames = 60,
) {
  for (let i = 0; i < frames; i++) {
    const next = zoomer.step(frame({ ...over, zoom }));
    if (next === null) break;
    zoom = next;
  }
  return zoom;
}

describe('refreshment auto zoom (specs/016 FR-021 to FR-023)', () => {
  it('eases two levels in at one level per second, then back after the end', () => {
    const z = createRefreshmentZoom();
    expect(ZOOM_IN_LEVELS).toBe(2);
    expect(z.step(frame({ current: drop(120_000) }))).toBeCloseTo(5.1);
    expect(settle(z, { current: drop(120_000) }, 5.1)).toBeCloseTo(7);
    expect(settle(z, { current: null }, 7)).toBeCloseTo(5);
    expect(z.step(frame({ zoom: 5 }))).toBeNull();
  });

  it('caps the target at the closest zoom', () => {
    const z = createRefreshmentZoom();
    expect(settle(z, { current: drop(120_000), maxZoom: 6 }, 5)).toBeCloseTo(6);
  });

  it('stops at once on user input and does not give the zoom back', () => {
    const z = createRefreshmentZoom();
    const zoom = settle(z, { current: drop(120_000) }, 5, 5);
    z.cancel();
    expect(z.step(frame({ current: drop(120_000), zoom }))).toBeNull();
    expect(z.step(frame({ current: null, zoom }))).toBeNull();
    // A new refreshment may zoom again.
    expect(z.step(frame({ current: drop(200_000, 1), zoom }))).not.toBeNull();
  });

  it('does nothing when not following on the globe, under reduced motion or late', () => {
    expect(
      createRefreshmentZoom().step(frame({ current: drop(120_000), active: false })),
    ).toBeNull();
    expect(
      createRefreshmentZoom().step(frame({ current: drop(120_000), reduced: true })),
    ).toBeNull();
    expect(createRefreshmentZoom().step(frame({ current: drop(14_000) }))).toBeNull();
  });

  it('forgets the zoom when following stops', () => {
    const z = createRefreshmentZoom();
    settle(z, { current: drop(120_000) }, 5, 5);
    expect(z.step(frame({ active: false, current: drop(120_000) }))).toBeNull();
    expect(z.step(frame({ current: null }))).toBeNull();
  });
});

describe('close-ups (specs/024 FR-013)', () => {
  const encounter: CurrentEncounter = {
    index: 0,
    kind: 'ufo',
    phase: 'act',
    phaseProgress: 0,
    startUtc: 0,
    endUtc: 120_000,
  };

  it('takes the refreshment, else the encounter, keyed apart', () => {
    expect(closeUpOf({ refreshment: NO_REFRESHMENT, encounter: NO_ENCOUNTER })).toBeNull();
    expect(
      closeUpOf({
        refreshment: NO_REFRESHMENT,
        encounter: { ...NO_ENCOUNTER, current: encounter },
      }),
    ).toEqual({ key: 'e0', endUtc: 120_000 });
  });

  it('zooms in for an encounter after a refreshment of the same index', () => {
    const z = createRefreshmentZoom();
    const zoom = settle(z, { current: drop(120_000) }, 5);
    const back = settle(z, { current: null }, zoom);
    expect(z.step(frame({ current: { key: 'e0', endUtc: 120_000 }, zoom: back }))).not.toBeNull();
  });
});
