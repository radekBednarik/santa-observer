// The 3D encounters (specs/024 research R3), managed for the sleigh layer: the figures live in the
// team's own model space, like the air-drop helper (refreshmentScene.ts), so they share its
// placement, size, sunlight and its hiding behind the planet. Built the first time a kind shows.
import type { Object3D } from 'three';
import type { Bringer, CurrentEncounter, EncounterKind } from '@santa/core';
import { buildEncounter, type BuiltEncounter } from './encounterModel.ts';
import { encounterPose } from './encounterPose.ts';
import { handsOf } from './refreshmentScene.ts';

export interface EncounterFrame {
  /** The kind in progress, or null. */
  kind: EncounterKind | null;
  /** Its figures are drawn this frame. */
  shown: boolean;
}

export interface EncounterScene {
  update(
    bringer: Bringer,
    current: CurrentEncounter | null,
    seconds: number,
    still: boolean,
  ): EncounterFrame;
  dispose(): void;
}

export function createEncounterScene(team: {
  add(object: Object3D): unknown;
  remove(object: Object3D): unknown;
}): EncounterScene {
  const built = new Map<string, BuiltEncounter>();
  // The parallel visitor depends on who is watched; every other kind is the same for both.
  const keyOf = (kind: EncounterKind, bringer: Bringer) =>
    kind === 'parallel' ? `parallel:${bringer}` : kind;
  const figuresFor = (kind: EncounterKind, bringer: Bringer): BuiltEncounter => {
    const key = keyOf(kind, bringer);
    let found = built.get(key);
    if (!found) {
      found = buildEncounter(kind, bringer);
      found.root.visible = false;
      team.add(found.root);
      built.set(key, found);
    }
    return found;
  };

  return {
    update(bringer, current, seconds, still) {
      const pose = encounterPose(current, { still, hands: handsOf(bringer) });
      const activeKey = pose ? keyOf(pose.kind, bringer) : null;
      for (const [key, model] of built) if (key !== activeKey) model.root.visible = false;
      if (!pose) return { kind: null, shown: false };
      const model = figuresFor(pose.kind, bringer);
      model.figures.forEach((figure, i) => {
        const p = pose.figures[i];
        if (!p) return;
        figure.position.set(...p.offset);
        figure.rotation.set(0, p.yawRad, p.bankRad);
      });
      model.animate(seconds, still, pose.effect, pose.fade);
      model.root.visible = pose.visible;
      return { kind: pose.kind, shown: pose.visible };
    },
    dispose() {
      for (const model of built.values()) {
        team.remove(model.root);
        model.dispose();
      }
      // A layer added again (style rebuilt) builds fresh models on first use.
      built.clear();
    },
  };
}
