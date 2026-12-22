import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { ENCOUNTER_KINDS, type Bringer, type EncounterKind } from '@santa/core';
import { framing } from '../closeUpScene.ts';
import { buildEncounter } from './encounterModel.ts';
import { encounterPoseAt, FIGURE_COUNT, visitorScale } from './encounterPose.ts';
import { buildAngelCarriers, buildBiplane } from './helperModel.ts';
import { buildJezisek } from './jezisekModel.ts';
import { teamLayout } from './layout.ts';
import { DRIVER_HANDS, DROP_LENGTH, HELPER_HOVER } from './refreshmentPose.ts';
import { handsOf } from './refreshmentScene.ts';
import { buildStand } from './standModel.ts';
import { buildSleigh } from './sleighModel.ts';

const size = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(object);
  return Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
};

describe.each(ENCOUNTER_KINDS)('%s figures (specs/024 R3)', (kind) => {
  for (const watched of ['santa', 'jezisek'] as const) {
    it(`builds one figure per pose for ${watched}, small next to the team, and frees it`, () => {
      const built = buildEncounter(kind, watched);
      expect(built.kind).toBe(kind);
      expect(built.figures).toHaveLength(FIGURE_COUNT[kind]);
      for (const figure of built.figures) {
        expect(size(figure)).toBeGreaterThan(0.02);
        expect(size(figure)).toBeLessThan(2);
      }
      built.animate(1.5, false, 1, 1);
      built.animate(2, true, 0, 0);
      expect(() => {
        built.dispose();
      }).not.toThrow();
    });
  }
});

describe('encounter figures', () => {
  it('give the jets no markings: grey bodies and red and green trails only', () => {
    const colours = new Set<number>();
    buildEncounter('jets', 'santa').root.traverse((o) => {
      if (o instanceof Mesh)
        colours.add((o.material as { color: { getHex(): number } }).color.getHex());
    });
    expect([...colours].sort()).toEqual([0x3bff6a, 0x5c6670, 0x7fc8ff, 0x9aa4ae, 0xff3b3b].sort());
  });

  it('shows the UFO beam only with the effect', () => {
    const ufo = buildEncounter('ufo', 'santa');
    ufo.animate(0, false, 0, 1);
    expect(ufo.root.getObjectByName('beam')?.visible).toBe(false);
    ufo.animate(0, false, 1, 1);
    expect(ufo.root.getObjectByName('beam')?.visible).toBe(true);
  });

  it('hides the parallel visitor when faded out', () => {
    const parallel = buildEncounter('parallel', 'jezisek');
    parallel.animate(0, false, 1, 0);
    expect(parallel.root.getObjectByName('visitor')?.visible).toBe(false);
    parallel.animate(0, false, 1, 1);
    expect(parallel.root.getObjectByName('visitor')?.visible).toBe(true);
  });
});

/** A stand-in for the loaded reindeer: a box of its size (layout.ts SOURCE). */
const herd = () => {
  const source = new Group();
  const box = new BoxGeometry(2.56, 5.38, 4.84).translate(0, 2.69, 0.62);
  source.add(new Mesh(box, new MeshStandardMaterial()));
  return { source, gallop: undefined };
};

/** An encounter posed at `s` seconds, as encounterScene.ts does it. */
function posed(kind: EncounterKind, watched: Bringer, s: number) {
  const options = { still: false, hands: handsOf(watched), watched };
  const pose = encounterPoseAt(kind, s, options);
  const built = buildEncounter(kind, watched, herd());
  built.figures.forEach((figure, i) => {
    const p = pose.figures[i];
    if (!p) return;
    figure.position.set(...p.offset);
    figure.rotation.set(0, p.yawRad, p.bankRad);
    figure.scale.setScalar(p.scale);
  });
  built.animate(s, false, pose.effect, pose.fade);
  built.trail?.((t) => encounterPoseAt(kind, t, options), s);
  built.root.updateWorldMatrix(true, true);
  return built;
}

/** Every corner of a figure in team space, soft glows aside. */
function corners(object: Object3D): Vector3[] {
  const points: Vector3[] = [];
  object.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible) return;
    if ((o.material as { blending: number }).blending === AdditiveBlending) return;
    const position = (o as Mesh).geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld));
    }
  });
  return points;
}

describe('the parallel world at true scale (specs/025 US2)', () => {
  /** Radius of the sphere drawn in a gift-bringer's skin colour, the head being the largest. */
  const head = (root: Object3D, skin: number) => {
    let radius = 0;
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const material = o.material as MeshStandardMaterial;
      if (material.color.getHex() !== skin) return;
      radius = Math.max(radius, size(o) / 2);
    });
    return radius;
  };

  it('matches the heads within 10 %, both ways (SC-003)', () => {
    const santa = head(buildSleigh(teamLayout()).root, 0xf1c7a1);
    const jezisek = head(buildJezisek().root, 0xf3cfae);
    expect(santa).toBeGreaterThan(0);
    for (const ratio of [
      (jezisek * visitorScale('santa')) / santa,
      (santa * visitorScale('jezisek')) / jezisek,
    ]) {
      expect(Math.abs(ratio - 1)).toBeLessThanOrEqual(0.1);
    }
  });

  it('brings nine see-through reindeer with Santa, and none with Ježíšek', () => {
    const santa = posed('parallel', 'jezisek', 60);
    const deer = santa.root.getObjectByName('reindeer');
    expect(deer?.children).toHaveLength(9);
    deer?.traverse((o) => {
      if (o instanceof Mesh) expect((o.material as MeshStandardMaterial).transparent).toBe(true);
    });
    expect(posed('parallel', 'santa', 60).root.getObjectByName('reindeer')).toBeUndefined();
  });

  it('keeps the visitor clear of the watched gift-bringer in the act (FR-011)', () => {
    const own = {
      santa: buildSleigh(teamLayout()).root,
      jezisek: buildJezisek().root,
    };
    for (const watched of ['santa', 'jezisek'] as const) {
      const visitor = posed('parallel', watched, 60).root.getObjectByName('visitor');
      const left = Math.min(...corners(visitor as Object3D).map((p) => p.x));
      own[watched].updateWorldMatrix(true, true);
      const right = Math.max(...corners(own[watched]).map((p) => p.x));
      expect(left).toBeGreaterThan(right);
    }
  });
});

describe('scenes fit the close-up (specs/025 SC-004)', () => {
  for (const watched of ['santa', 'jezisek'] as const) {
    it.each(ENCOUNTER_KINDS)(`%s, watching ${watched}`, (kind) => {
      const { share, focus } = framing({ kind, bringer: watched });
      const centre = new Vector3(...focus);
      for (const s of [40, 60, 80]) {
        for (const figure of posed(kind, watched, s).figures) {
          for (const p of corners(figure)) {
            expect(p.distanceTo(centre) * share).toBeLessThanOrEqual(0.5);
          }
        }
      }
    });
  }
});

describe('drinks fit the close-up (specs/025 SC-004)', () => {
  for (const bringer of ['santa', 'jezisek'] as const) {
    it.each(['pit-stop', 'air-drop'] as const)(`%s, watching ${bringer}`, (kind) => {
      const { share, focus } = framing({ kind, bringer });
      let figure: Object3D;
      if (kind === 'pit-stop') {
        figure = buildStand(bringer).root;
      } else {
        const helper = bringer === 'jezisek' ? buildAngelCarriers() : buildBiplane();
        const shift = handsOf(bringer).map((v, i) => v - (DRIVER_HANDS[i] ?? 0));
        helper.root.position.set(
          HELPER_HOVER[0] + (shift[0] ?? 0),
          HELPER_HOVER[1] + (shift[1] ?? 0),
          HELPER_HOVER[2] + (shift[2] ?? 0),
        );
        helper.setPose({ basketDrop: 1, dropLength: DROP_LENGTH });
        figure = helper.root;
      }
      figure.updateWorldMatrix(true, true);
      const centre = new Vector3(...focus);
      for (const p of corners(figure)) {
        expect(p.distanceTo(centre) * share).toBeLessThanOrEqual(0.5);
      }
    });
  }
});

describe('wings and smoke in motion (specs/025 US3, US4)', () => {
  it('changes the wings with time, and holds them when still', () => {
    for (const kind of ['stork', 'geese'] as const) {
      const built = buildEncounter(kind, 'santa');
      const shape = (t: number, still: boolean) => {
        built.animate(t, still, 0, 1);
        return corners(built.root.getObjectByName('wings') as Object3D).map((p) => p.y);
      };
      expect(shape(2, false)).not.toEqual(shape(2.2, false));
      expect(shape(2, true)).toEqual(shape(2.2, true));
    }
  });

  it('starts each trail at its wingtip', () => {
    const jets = posed('jets', 'santa', 60);
    const red = jets.root.getObjectByName('trail-red') as Mesh;
    const jet = jets.figures[0] as Object3D;
    const tip = jet.localToWorld(new Vector3(0.2, -0.005, -0.17));
    const start = new Vector3().fromBufferAttribute(red.geometry.getAttribute('position'), 0);
    expect(start.distanceTo(tip)).toBeLessThan(0.02);
  });
});
