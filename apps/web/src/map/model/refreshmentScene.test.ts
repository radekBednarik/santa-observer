import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import type { CurrentRefreshment } from '@santa/core';
import { createRefreshmentScene } from './refreshmentScene.ts';

const drop = (phase: CurrentRefreshment['phase'], phaseProgress = 0.5): CurrentRefreshment => ({
  index: 0,
  kind: 'air-drop',
  phase,
  phaseProgress,
  startUtc: 0,
  endUtc: 120_000,
});
const pit = (phase: CurrentRefreshment['phase']): CurrentRefreshment => ({
  ...drop(phase),
  kind: 'pit-stop',
});

describe('refreshment scene (specs/016 R6)', () => {
  it('shows the biplane during Santa air drops and the mug while drinking', () => {
    const team = new Group();
    const scene = createRefreshmentScene(team);
    expect(scene.update('santa', drop('fly-in'), 0, false)).toEqual({
      helper: 'plane',
      helperShown: true,
      mugShown: false,
      lift: 1,
      parked: false,
    });
    expect(scene.update('santa', drop('drinking'), 1, false).mugShown).toBe(true);
    expect(team.children.filter((c) => c.visible)).toHaveLength(2);
    expect(scene.update('santa', null, 2, false)).toMatchObject({ helper: null, mugShown: false });
    expect(team.children.filter((c) => c.visible)).toHaveLength(0);
    scene.dispose();
    expect(team.children).toHaveLength(0);
  });

  it('uses the angels for Ježíšek and hides Santa helpers after a switch', () => {
    const team = new Group();
    const scene = createRefreshmentScene(team);
    scene.update('santa', drop('lower'), 0, true);
    expect(scene.update('jezisek', drop('lower'), 0, true).helper).toBe('angels');
    expect(team.children.filter((c) => c.visible)).toHaveLength(1);
  });

  it('lowers the team during a pit stop landing', () => {
    const scene = createRefreshmentScene(new Group());
    expect(scene.update('santa', pit('drinking'), 0, true).lift).toBe(0);
    // Standing still while he drinks; galloping again from the take-off (user feedback).
    expect(scene.update('santa', pit('landing'), 0, true).parked).toBe(false);
    expect(scene.update('santa', pit('drinking'), 0, true).parked).toBe(true);
    expect(scene.update('santa', pit('take-off'), 0, true).parked).toBe(false);
    expect(scene.update('santa', drop('drinking'), 0, true).parked).toBe(false);
    expect(scene.update('santa', pit('drinking'), 0, true).helper).toBeNull();
  });

  it('builds one stand model per gift-bringer, only the active one visible', () => {
    const scene = createRefreshmentScene(new Group());
    const santa = scene.stand('santa');
    const jezisek = scene.stand('jezisek');
    expect(scene.stand('santa')).toBe(santa);
    expect(santa.root.visible).toBe(true);
    expect(jezisek.root.visible).toBe(false);
  });
});
