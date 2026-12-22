// The 3D encounters (specs/024 research R3), managed for the sleigh layer: the figures live in the
// team's own model space, like the air-drop helper (refreshmentScene.ts), so they share its
// placement, size, sunlight and its hiding behind the planet. Built the first time a kind shows.
import type { AnimationClip, Object3D } from 'three';
import type { Bringer, CurrentEncounter, EncounterKind } from '@santa/core';
import { buildEncounter, type BuiltEncounter } from './encounterModel.ts';
import { elapsedSeconds, encounterPose, encounterPoseAt } from './encounterPose.ts';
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

/** The loaded reindeer, lent to the visiting Santa (specs/025): cloned, never changed. */
export interface Herd {
  source: Object3D;
  gallop: AnimationClip | undefined;
}

export function createEncounterScene(
  team: {
    add(object: Object3D): unknown;
    remove(object: Object3D): unknown;
  },
  getHerd: () => Herd | null = () => null,
): EncounterScene {
  const built = new Map<string, BuiltEncounter>();
  // The parallel visitor depends on who is watched; every other kind is the same for both.
  const keyOf = (kind: EncounterKind, bringer: Bringer) =>
    kind === 'parallel' ? `parallel:${bringer}` : kind;
  const figuresFor = (kind: EncounterKind, bringer: Bringer): BuiltEncounter => {
    const key = keyOf(kind, bringer);
    let found = built.get(key);
    if (!found) {
      found = buildEncounter(kind, bringer, getHerd());
      found.root.visible = false;
      team.add(found.root);
      built.set(key, found);
    }
    return found;
  };

  return {
    update(bringer, current, seconds, still) {
      const options = { still, hands: handsOf(bringer), watched: bringer };
      const pose = encounterPose(current, options);
      const activeKey = pose ? keyOf(pose.kind, bringer) : null;
      for (const [key, model] of built) if (key !== activeKey) model.root.visible = false;
      if (!pose) return { kind: null, shown: false };
      const model = figuresFor(pose.kind, bringer);
      model.figures.forEach((figure, i) => {
        const p = pose.figures[i];
        if (!p) return;
        figure.position.set(...p.offset);
        figure.rotation.set(0, p.yawRad, p.bankRad);
        figure.scale.setScalar(p.scale);
      });
      model.animate(seconds, still, pose.effect, pose.fade);
      if (current) {
        const { kind } = pose;
        model.trail?.(
          (s) => encounterPoseAt(kind, s, options),
          still ? 0 : elapsedSeconds(current),
        );
      }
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
