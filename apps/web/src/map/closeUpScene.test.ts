import { describe, expect, it } from 'vitest';
import { ENCOUNTER_KINDS } from '@santa/core';
import { closeUpCenter, closeUpSizePx, framing, type CloseUpView } from './closeUpScene.ts';
import { sizePx } from './model/size.ts';

const laptop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const view = (over: Partial<CloseUpView> = {}): CloseUpView => ({
  scene: { kind: 'jets', bringer: 'santa' },
  amount: 1,
  handZoom: 0,
  ...over,
});
const drop = { kind: 'air-drop', bringer: 'santa' } as const;

describe('framing (specs/025 FR-001, FR-002)', () => {
  it('takes about half of the screen for drinks and 35 to 40 % for encounters', () => {
    for (const bringer of ['santa', 'jezisek'] as const) {
      expect(framing({ kind: 'air-drop', bringer }).share).toBeCloseTo(0.5, 1);
      for (const kind of ENCOUNTER_KINDS) {
        const { share } = framing({ kind, bringer });
        // Santa's whole team beside Ježíšek does not fit at 35 % (spec clarification).
        const fullTeam = kind === 'parallel' && bringer === 'jezisek';
        expect(share).toBeGreaterThanOrEqual(fullTeam ? 0.25 : 0.35);
        expect(share).toBeLessThanOrEqual(0.4);
      }
    }
  });
});

describe('closeUpSizePx', () => {
  it('is the usual size without a close-up', () => {
    expect(closeUpSizePx(5, laptop, null)).toBe(sizePx(5, laptop));
    expect(closeUpSizePx(5, laptop, view({ amount: 0 }))).toBe(sizePx(5, laptop));
  });

  it('grows to its share of the shorter side, smoothly with the amount (SC-001)', () => {
    const full = closeUpSizePx(5, laptop, view());
    expect(full).toBeCloseTo(framing(view().scene).share * 900, 9);
    expect(full / sizePx(5, laptop)).toBeGreaterThanOrEqual(1.7);
    expect(closeUpSizePx(5, laptop, view({ scene: drop })) / sizePx(5, laptop)).toBeGreaterThan(
      2.2,
    );
    const half = closeUpSizePx(5, laptop, view({ amount: 0.5 }));
    expect(half).toBeCloseTo((full + sizePx(5, laptop)) / 2, 9);
  });

  it('grows more than the ground does (SC-002)', () => {
    expect(closeUpSizePx(5, laptop, view()) / sizePx(4, laptop)).toBeGreaterThan(2);
  });

  it('follows the wheel within limits, never below the usual size (FR-006)', () => {
    const full = closeUpSizePx(5, phone, view());
    expect(closeUpSizePx(5.5, phone, view({ handZoom: 0.5 }))).toBeCloseTo(full * 2 ** 0.3, 6);
    expect(closeUpSizePx(12, phone, view({ handZoom: 7 }))).toBeCloseTo(full * 1.6, 6);
    expect(closeUpSizePx(0, phone, view({ handZoom: -5 }))).toBeGreaterThanOrEqual(
      sizePx(0, phone),
    );
  });
});

describe('closeUpCenter (FR-004)', () => {
  const aim = {
    position: [15, 50] as [number, number],
    headingDeg: 0,
    lengthPx: 400,
    zoom: 5,
    bearing: 0,
    pitch: 0,
    view: view({ scene: { kind: 'stork', bringer: 'santa' } }),
  };

  it('stays on the gift-bringer without a close-up', () => {
    expect(closeUpCenter({ ...aim, view: null })).toEqual([15, 50]);
    const none = closeUpCenter({ ...aim, view: view({ amount: 0 }) });
    expect(none[0]).toBeCloseTo(15, 9);
    expect(none[1]).toBeCloseTo(50, 9);
  });

  it('moves towards the visitor, turned with the heading', () => {
    // The stork flies on the team's right (-X): east when heading north, west when heading south.
    expect(closeUpCenter(aim)[0]).toBeGreaterThan(15.5);
    expect(closeUpCenter({ ...aim, headingDeg: 180 })[0]).toBeLessThan(14.5);
  });

  it('looks further along the view when tilted, as the scene is up in the air', () => {
    const scene = view({ scene: drop });
    const flat = closeUpCenter({ ...aim, view: scene });
    const north = closeUpCenter({ ...aim, view: scene, pitch: 50 });
    const south = closeUpCenter({ ...aim, view: scene, pitch: 50, bearing: 180 });
    expect(north[1]).toBeGreaterThan(flat[1] + 1);
    expect(south[1]).toBeLessThan(flat[1] - 1);
    expect(closeUpCenter({ ...aim, view: scene, pitch: 85 })[1]).toBeCloseTo(
      closeUpCenter({ ...aim, view: scene, pitch: 60 })[1],
      9,
    );
  });

  it('raises the scene on screen by aiming nearer to the viewer', () => {
    const usual = closeUpCenter({ ...aim, pitch: 50 });
    const raised = closeUpCenter({ ...aim, pitch: 50, raisePx: 80 });
    expect(raised[1]).toBeLessThan(usual[1] - 0.5);
  });

  it('crosses the date line and stays finite at the poles', () => {
    const wrapped = closeUpCenter({ ...aim, position: [179.9, 0] });
    expect(wrapped[0]).toBeLessThan(-170);
    for (const lat of [90, -90, 89.9]) {
      const [lng, l] = closeUpCenter({ ...aim, position: [0, lat], pitch: 50 });
      expect(Number.isFinite(lng) && Number.isFinite(l)).toBe(true);
      expect(Math.abs(l)).toBeLessThanOrEqual(90);
    }
  });
});
