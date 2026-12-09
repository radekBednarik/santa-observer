import { Box3, Mesh, InstancedMesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { homeLayout, type SantaHomeLayout } from '../home/homeLayout.ts';
import { buildHome, HOME_PARTS } from './homeModel.ts';

const layout = homeLayout('santa') as SantaHomeLayout;

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};

describe("Santa's home model (specs/014 contracts/home-ui.md)", () => {
  const home = buildHome(layout);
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
    expect(meshes).toBeLessThanOrEqual(40);
  });

  it('reports and contains every named part', () => {
    expect(home.parts).toEqual([...HOME_PARTS]);
    for (const name of HOME_PARTS) expect(named(name).children.length).toBeGreaterThan(0);
  });

  it('floats the island where the layout says', () => {
    const island = box(named('island'));
    expect(island.max.y).toBeGreaterThanOrEqual(layout.island.top - 1e-6);
    expect(island.max.y).toBeLessThan(layout.island.top + 0.08); // snow drifts
    expect(island.min.y).toBeGreaterThanOrEqual(layout.island.bottom - 0.2);
    expect(island.max.z).toBeLessThan(0);
  });

  it('has a stable door per stall and three elves', () => {
    const doors = named('stable-doors').children[0];
    expect(doors).toBeInstanceOf(InstancedMesh);
    expect((doors as InstancedMesh).count).toBe(layout.stalls.length);
    expect(named('elves').children).toHaveLength(3);
  });

  it('rolls the garage door up when opened', () => {
    const closed = box(named('garage-door'));
    home.setDoors(1);
    const open = box(named('garage-door'));
    expect(open.max.y - open.min.y).toBeLessThan((closed.max.y - closed.min.y) / 4);
    home.setDoors(0);
  });

  it('moves the elves with time, and not when still', () => {
    const elf = named('elves').children[0] as Object3D;
    home.animate(0, false);
    const a = elf.position.clone();
    home.animate(2, false);
    expect(elf.position.distanceTo(a)).toBeGreaterThan(0.01);
    home.animate(0, true);
    const b = elf.position.clone();
    home.animate(2, true);
    expect(elf.position.distanceTo(b)).toBe(0);
  });

  it('frees its resources', () => {
    expect(() => {
      home.dispose();
    }).not.toThrow();
  });
});
