import { Box3, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { buildStand, STAND_GROUND_Y, STAND_PARTS, STAND_SIDE_OFFSET } from './standModel.ts';

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};

/** Summed brightness of every material in a part (emissive for lit, colour for glowing ones). */
const glow = (object: Object3D) => {
  let total = 0;
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshStandardMaterial | MeshBasicMaterial;
    const c = m instanceof MeshStandardMaterial ? m.emissive : m.color;
    total += c.r + c.g + c.b;
  });
  return total;
};

describe.each(['santa', 'jezisek'] as const)('buildStand(%s) (specs/016 research R6)', (kind) => {
  const stand = buildStand(kind);
  const named = (name: string) => {
    const found = stand.root.getObjectByName(name);
    if (!found) throw new Error(`missing part ${name}`);
    return found;
  };

  it('reports and contains every named part', () => {
    expect(stand.parts).toEqual([...STAND_PARTS[kind]]);
    for (const name of STAND_PARTS[kind]) expect(named(name).children.length).toBeGreaterThan(0);
  });

  it('has an elf at the Santa stands and an angel at the Ježíšek ones', () => {
    expect(STAND_PARTS[kind]).toContain(kind === 'santa' ? 'elf' : 'angel');
    expect(STAND_PARTS[kind]).not.toContain(kind === 'santa' ? 'angel' : 'elf');
  });

  it('stands on the ground beside the path, about 0.6 units wide', () => {
    const hut = box(named('hut'));
    expect(hut.min.y).toBeCloseTo(STAND_GROUND_Y, 3);
    expect(STAND_GROUND_Y).toBeCloseTo(-0.15, 12);
    const size = hut.getSize(hut.min.clone());
    expect(size.z).toBeGreaterThan(0.5);
    expect(size.z).toBeLessThan(0.75);
    // Clear of the parked sleigh (x within ±0.1 of the path).
    const all = box(stand.root);
    expect(all.min.x).toBeGreaterThan(0.15);
    expect((hut.min.x + hut.max.x) / 2).toBeCloseTo(STAND_SIDE_OFFSET, 1);
  });

  it('puts the mug sign on the roof with the steam above it', () => {
    const sign = box(named('sign'));
    const hut = box(named('hut'));
    expect(sign.min.y).toBeGreaterThan(hut.max.y - 0.1);
    stand.animate(0.5, false);
    expect(box(named('steam')).min.y).toBeGreaterThan(sign.min.y);
  });

  it('dims the sign and lantern and hides the steam once used', () => {
    stand.setUsed(false);
    const fresh = glow(named('sign')) + glow(named('lantern'));
    expect(named('steam').visible).toBe(true);
    stand.setUsed(true);
    expect(glow(named('sign')) + glow(named('lantern'))).toBeLessThan(fresh * 0.6);
    expect(named('steam').visible).toBe(false);
    stand.setUsed(false);
    expect(glow(named('sign')) + glow(named('lantern'))).toBeCloseTo(fresh, 6);
  });

  it('lets the steam rise with time, and not when still', () => {
    const puff = named('steam').children[0] as Object3D;
    stand.animate(0, false);
    const a = puff.position.clone();
    stand.animate(0.7, false);
    expect(puff.position.distanceTo(a)).toBeGreaterThan(0.001);
    stand.animate(0, true);
    const b = puff.position.clone();
    stand.animate(3, true);
    expect(puff.position.distanceTo(b)).toBe(0);
  });

  it('keeps the draw calls low', () => {
    let meshes = 0;
    stand.root.traverse((o) => {
      if (o instanceof Mesh) meshes++;
    });
    expect(meshes).toBeLessThanOrEqual(45);
  });

  it('frees its resources', () => {
    expect(() => {
      buildStand(kind).dispose();
    }).not.toThrow();
  });
});
