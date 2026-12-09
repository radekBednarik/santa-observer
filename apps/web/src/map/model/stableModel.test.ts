import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { homeLayout, type JezisekHomeLayout } from '../home/homeLayout.ts';
import { buildStable, STABLE_PARTS } from './stableModel.ts';

const layout = homeLayout('jezisek') as JezisekHomeLayout;

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};

describe("Ježíšek's home model (specs/014 contracts/home-ui.md)", () => {
  const home = buildStable(layout);
  const named = (name: string) => {
    const found = home.root.getObjectByName(name);
    if (!found) throw new Error(`missing part ${name}`);
    return found;
  };

  it('keeps the draw calls low (FR-017): static parts merged per colour', () => {
    let meshes = 0;
    home.root.traverse((object) => {
      if (object instanceof Mesh) meshes++;
    });
    expect(meshes).toBeLessThanOrEqual(20);
  });

  it('reports and contains every named part', () => {
    expect(home.parts).toEqual([...STABLE_PARTS]);
    for (const name of STABLE_PARTS) expect(named(name).children.length).toBeGreaterThan(0);
  });

  it('shines the star above the stable roof', () => {
    const stable = box(named('stable'));
    const star = box(named('star'));
    expect(star.max.y).toBeGreaterThan(stable.max.y + 0.2);
  });

  it('animates without errors, and frees its resources', () => {
    expect(() => {
      home.animate(1.2, false);
      home.animate(1.2, true);
      home.setDoors(1);
      home.dispose();
    }).not.toThrow();
  });
});
