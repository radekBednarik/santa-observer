// The 3D refreshments (specs/016 research R6), managed for the sleigh layer: the helper (elf
// biplane or two angels) and the mug live in the team's own model space, so they share its
// placement, size and sunlight; the stands are one model per gift-bringer drawn at every stand.
import { Group, Scene, type Object3D } from 'three';
import type { Bringer, CurrentRefreshment } from '@santa/core';
import {
  buildAngelCarriers,
  buildBiplane,
  buildDrinkMug,
  disposeTree,
  type BuiltHelper,
} from './helperModel.ts';
import { buildStand, type BuiltStand } from './standModel.ts';
import {
  DRIVER_HANDS,
  DROP_LENGTH,
  helperPose,
  isDrinking,
  pitStopLift,
  type HelperPose,
} from './refreshmentPose.ts';

type Triple = readonly [number, number, number];

/** Ježíšek's right hand in his figure (jezisekModel.ts): his cocoa goes there. */
const JEZISEK_HAND: Triple = [0.03, 0.24, 0.07];
export const handsOf = (bringer: Bringer): Triple =>
  bringer === 'jezisek' ? JEZISEK_HAND : DRIVER_HANDS;

export interface RefreshmentFrame {
  helper: 'plane' | 'angels' | null;
  helperShown: boolean;
  mugShown: boolean;
  /** 1 at flight height, 0 parked on the ground (pit stop). */
  lift: number;
  /**
   * Standing at a pit stop (its drinking phase): the reindeer stop galloping and the team stops
   * bobbing until the take-off (user feedback on specs/016).
   */
  parked: boolean;
}

export interface RefreshmentScene {
  /** Pose the helper and mug for this frame; returns what is shown. */
  update(
    bringer: Bringer,
    current: CurrentRefreshment | null,
    seconds: number,
    still: boolean,
  ): RefreshmentFrame;
  /** The stand model of a gift-bringer (built the first time), for `standScene`. */
  stand(bringer: Bringer): BuiltStand;
  readonly standScene: Scene;
  dispose(): void;
}

export function createRefreshmentScene(team: {
  add(object: Object3D): unknown;
  remove(object: Object3D): unknown;
}): RefreshmentScene {
  const standScene = new Scene();
  const helpers: Partial<Record<Bringer, BuiltHelper>> = {};
  const mugs: Partial<Record<Bringer, Group>> = {};
  const stands: Partial<Record<Bringer, BuiltStand>> = {};

  const helperFor = (bringer: Bringer): BuiltHelper => {
    let built = helpers[bringer];
    if (!built) {
      built = bringer === 'jezisek' ? buildAngelCarriers() : buildBiplane();
      built.root.visible = false;
      team.add(built.root);
      helpers[bringer] = built;
    }
    return built;
  };
  const mugFor = (bringer: Bringer): Group => {
    let mug = mugs[bringer];
    if (!mug) {
      mug = buildDrinkMug(bringer);
      mug.position.set(...handsOf(bringer));
      mug.visible = false;
      team.add(mug);
      mugs[bringer] = mug;
    }
    return mug;
  };

  const placeHelper = (helper: BuiltHelper, pose: HelperPose, bringer: Bringer) => {
    // The pose hovers over the driver's hands; Ježíšek's hands are elsewhere in his figure.
    const shift = handsOf(bringer).map((v, i) => v - (DRIVER_HANDS[i] ?? 0));
    helper.root.position.set(
      pose.offset[0] + (shift[0] ?? 0),
      pose.offset[1] + (shift[1] ?? 0),
      pose.offset[2] + (shift[2] ?? 0),
    );
    helper.root.rotation.set(0, 0, pose.bankRad);
    helper.setPose({ basketDrop: pose.basketDrop, dropLength: DROP_LENGTH });
  };

  return {
    standScene,
    update(bringer, current, seconds, still) {
      const pose = helperPose(current);
      let helperShown = false;
      for (const [owner, helper] of Object.entries(helpers) as [Bringer, BuiltHelper][]) {
        if (owner !== bringer) helper.root.visible = false;
      }
      if (pose) {
        const helper = helperFor(bringer);
        placeHelper(helper, pose, bringer);
        helper.root.visible = pose.visible;
        helper.animate(seconds, still);
        helperShown = pose.visible;
      } else if (helpers[bringer]) {
        helpers[bringer].root.visible = false;
      }
      const drinking = isDrinking(current);
      for (const [owner, mug] of Object.entries(mugs) as [Bringer, Group][]) {
        if (owner !== bringer) mug.visible = false;
      }
      if (drinking) mugFor(bringer).visible = true;
      else if (mugs[bringer]) mugs[bringer].visible = false;
      return {
        helper: pose ? (bringer === 'jezisek' ? 'angels' : 'plane') : null,
        helperShown,
        mugShown: drinking,
        lift: pitStopLift(current),
        parked: current?.kind === 'pit-stop' && drinking,
      };
    },
    stand(bringer) {
      let built = stands[bringer];
      if (!built) {
        built = buildStand(bringer);
        standScene.add(built.root);
        stands[bringer] = built;
      }
      for (const [owner, model] of Object.entries(stands) as [Bringer, BuiltStand][]) {
        model.root.visible = owner === bringer;
      }
      return built;
    },
    dispose() {
      for (const helper of Object.values(helpers)) {
        team.remove(helper.root);
        helper.dispose();
      }
      for (const mug of Object.values(mugs)) {
        team.remove(mug);
        disposeTree(mug);
      }
      for (const stand of Object.values(stands)) {
        standScene.remove(stand.root);
        stand.dispose();
      }
      // A layer added again (style rebuilt) builds fresh models on first use.
      for (const record of [helpers, mugs, stands]) {
        delete record.santa;
        delete record.jezisek;
      }
    },
  };
}
