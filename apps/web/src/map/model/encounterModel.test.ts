import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { ENCOUNTER_KINDS } from '@santa/core';
import { buildEncounter } from './encounterModel.ts';
import { FIGURE_COUNT } from './encounterPose.ts';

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
