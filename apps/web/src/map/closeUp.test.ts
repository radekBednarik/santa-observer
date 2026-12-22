import { describe, expect, it } from 'vitest';
import { NO_ENCOUNTER, NO_REFRESHMENT, type CurrentEncounter } from '@santa/core';
import { closeUpOf, createCloseUp, ZOOM_IN_LEVELS, type CloseUp } from './closeUp.ts';

const drop = (endUtc: number, index = 0): CloseUp => ({
  key: `r${String(index)}`,
  endUtc,
  scene: { kind: 'air-drop', bringer: 'santa' },
});
const frame = (over: Partial<Parameters<ReturnType<typeof createCloseUp>['step']>[0]>) => ({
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
  zoomer: ReturnType<typeof createCloseUp>,
  over: Partial<Parameters<ReturnType<typeof createCloseUp>['step']>[0]>,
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
  it('eases one level in over two seconds, then back after the end (specs/025 FR-003, FR-005)', () => {
    const z = createCloseUp();
    expect(ZOOM_IN_LEVELS).toBe(1);
    expect(z.step(frame({ current: drop(120_000) }))).toBeCloseTo(5.05);
    expect(settle(z, { current: drop(120_000) }, 5.05)).toBeCloseTo(6);
    expect(settle(z, { current: null }, 6)).toBeCloseTo(5);
    expect(z.step(frame({ zoom: 5 }))).toBeNull();
  });

  it('caps the target at the closest zoom', () => {
    const z = createCloseUp();
    expect(settle(z, { current: drop(120_000), maxZoom: 5.5 }, 5)).toBeCloseTo(5.5);
  });

  it('stops at once on user input and does not give the zoom back', () => {
    const z = createCloseUp();
    const zoom = settle(z, { current: drop(120_000) }, 5, 5);
    z.cancel();
    expect(z.step(frame({ current: drop(120_000), zoom }))).toBeNull();
    expect(z.step(frame({ current: null, zoom }))).toBeNull();
    // A new refreshment may zoom again.
    expect(z.step(frame({ current: drop(200_000, 1), zoom }))).not.toBeNull();
  });

  it('does nothing when not following on the globe, under reduced motion or late', () => {
    expect(createCloseUp().step(frame({ current: drop(120_000), active: false }))).toBeNull();
    expect(createCloseUp().step(frame({ current: drop(120_000), reduced: true }))).toBeNull();
    expect(createCloseUp().step(frame({ current: drop(14_000) }))).toBeNull();
  });

  it('forgets the zoom when following stops', () => {
    const z = createCloseUp();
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
    expect(closeUpOf({ refreshment: NO_REFRESHMENT, encounter: NO_ENCOUNTER }, 'santa')).toBeNull();
    expect(
      closeUpOf(
        { refreshment: NO_REFRESHMENT, encounter: { ...NO_ENCOUNTER, current: encounter } },
        'jezisek',
      ),
    ).toEqual({
      key: 'jezisek:e0',
      endUtc: 120_000,
      scene: { kind: 'ufo', bringer: 'jezisek' },
    });
  });

  it('zooms in for an encounter after a refreshment of the same index', () => {
    const z = createCloseUp();
    const zoom = settle(z, { current: drop(120_000) }, 5);
    const back = settle(z, { current: null }, zoom);
    expect(z.step(frame({ current: { ...drop(120_000), key: 'e0' }, zoom: back }))).not.toBeNull();
  });
});

describe('enlargement (specs/025 FR-005, FR-006)', () => {
  /** Run `frames` frames of 100 ms, the zoom following the controller. */
  const run = (
    c: ReturnType<typeof createCloseUp>,
    over: Parameters<typeof frame>[0],
    zoom: number,
    frames: number,
  ) => {
    for (let i = 0; i < frames; i++) zoom = c.step(frame({ ...over, zoom })) ?? zoom;
    return zoom;
  };

  it('eases in over two seconds, holds, and eases out after the end', () => {
    const c = createCloseUp();
    expect(c.view()).toBeNull();
    const current = drop(120_000);
    let zoom = run(c, { current }, 5, 10);
    expect(c.view()?.amount).toBeCloseTo(0.5, 6);
    zoom = run(c, { current }, zoom, 30);
    expect(c.view()).toEqual({ scene: current.scene, amount: 1, handZoom: 0 });
    zoom = run(c, {}, zoom, 10);
    expect(c.view()?.amount).toBeCloseTo(0.5, 6);
    expect(c.view()?.scene).toEqual(current.scene);
    run(c, {}, zoom, 11);
    expect(c.view()).toBeNull();
  });

  it('stays large when the visitor takes the camera and counts their own zooming', () => {
    const c = createCloseUp();
    const current = drop(120_000);
    const zoom = run(c, { current }, 5, 5);
    c.cancel();
    run(c, { current }, zoom, 30);
    expect(c.view()).toMatchObject({ amount: 1, handZoom: 0 });
    c.cancel();
    run(c, { current }, zoom - 0.5, 1);
    expect(c.view()?.handZoom).toBeCloseTo(-0.5, 9);
    run(c, {}, zoom - 0.5, 21);
    expect(c.view()).toBeNull();
  });

  it('eases out when following stops and in again when it is back on', () => {
    const c = createCloseUp();
    const current = drop(120_000);
    const zoom = run(c, { current }, 5, 30);
    run(c, { current, active: false }, zoom, 10);
    expect(c.view()?.amount).toBeCloseTo(0.5, 6);
    run(c, { current }, zoom, 10);
    expect(c.view()?.amount).toBe(1);
    run(c, { current, active: false }, zoom, 21);
    expect(c.view()).toBeNull();
  });

  it('goes back when reduced motion is turned on in the middle', () => {
    const c = createCloseUp();
    const current = drop(120_000);
    const zoom = run(c, { current }, 5, 10);
    expect(zoom).toBeGreaterThan(5);
    expect(run(c, { current, reduced: true }, zoom, 30)).toBeCloseTo(5, 6);
    expect(c.view()).toBeNull();
  });

  it('hands over the zoom to give back once, unless the visitor took over', () => {
    const c = createCloseUp();
    run(c, { current: drop(120_000) }, 5, 30);
    expect(c.releaseZoom()).toBe(5);
    expect(c.releaseZoom()).toBeNull();
    const taken = createCloseUp();
    run(taken, { current: drop(120_000) }, 5, 30);
    taken.cancel();
    expect(taken.releaseZoom()).toBeNull();
  });

  it('starts anew for the other gift-bringer', () => {
    const c = createCloseUp();
    const santa = { ...drop(120_000), key: 'santa:r0' };
    const jezisek = { ...drop(120_000), key: 'jezisek:r0' };
    let zoom = run(c, { current: santa }, 5, 30);
    zoom = run(c, { current: jezisek }, zoom, 60);
    expect(zoom).toBeCloseTo(6, 6);
    expect(c.view()?.amount).toBe(1);
  });

  it('does not start under reduced motion or for the last seconds of an event (FR-008)', () => {
    const c = createCloseUp();
    run(c, { current: drop(120_000), reduced: true }, 5, 5);
    expect(c.view()).toBeNull();
    run(c, { current: drop(14_000) }, 5, 5);
    expect(c.view()).toBeNull();
  });
});
