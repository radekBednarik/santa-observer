import { AdditiveBlending, Box3, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { buildJezisek, JEZISEK_PARTS } from './jezisekModel.ts';

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};
const centre = (object: Object3D) => box(object).getCenter(box(object).min.clone());

describe('buildJezisek (specs/012 FR-009, research R3)', () => {
  const figure = buildJezisek();
  const part = (name: string) => {
    const found = figure.root.getObjectByName(name);
    if (!found) throw new Error(`missing part ${name}`);
    return found;
  };

  it('has the child, his robe and halo, the cloud, two angels and the glow', () => {
    expect(JEZISEK_PARTS).toEqual([
      'child',
      'robe',
      'halo',
      'cloud',
      'angel-left',
      'angel-right',
      'glow',
    ]);
    for (const name of JEZISEK_PARTS) expect(part(name)).toBeTruthy();
    expect(figure.parts).toEqual([...JEZISEK_PARTS]);
  });

  it('has no sleigh, reindeer, reins or sack', () => {
    const names: string[] = [];
    figure.root.traverse((o) => names.push(o.name));
    expect(names.join(' ')).not.toMatch(/sleigh|reindeer|rein|sack|runner/);
  });

  it('floats the child on the cloud with the halo behind his head', () => {
    const child = box(part('child'));
    const cloud = box(part('cloud'));
    const halo = box(part('halo'));
    expect(cloud.max.y).toBeLessThan(child.max.y);
    expect(centre(part('cloud')).y).toBeLessThan(centre(part('child')).y);
    // The halo rings the top of his head, from behind.
    expect(centre(part('halo')).y).toBeGreaterThan(centre(part('robe')).y);
    expect(halo.max.y).toBeGreaterThanOrEqual(child.max.y - 1e-6);
    expect(centre(part('halo')).z).toBeLessThan(centre(part('robe')).z);
  });

  it('places one angel on each side, a little behind him', () => {
    const left = centre(part('angel-left'));
    const right = centre(part('angel-right'));
    const child = centre(part('child'));
    expect(left.x).toBeGreaterThan(child.x + 0.1);
    expect(right.x).toBeLessThan(child.x - 0.1);
    expect(left.z).toBeLessThan(child.z);
    expect(right.z).toBeLessThan(child.z);
    expect(figure.wings).toHaveLength(4);
  });

  it('fits within the team length and keeps the glow soft and at most twice his size', () => {
    figure.root.updateWorldMatrix(true, true);
    const body = new Box3();
    for (const child of figure.body.children) {
      if (child.name === 'glow') continue;
      body.union(box(child));
    }
    const size = body.getSize(body.min.clone());
    const extent = Math.max(size.x, size.y, size.z);
    expect(extent).toBeLessThanOrEqual(1);
    expect(extent).toBeGreaterThan(0.3);
    const glow = box(part('glow')).getSize(body.min.clone());
    expect(Math.max(glow.x, glow.y, glow.z)).toBeLessThanOrEqual(2 * extent);
    part('glow').traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const material = o.material as MeshBasicMaterial;
      expect(material.blending).toBe(AdditiveBlending);
      expect(material.depthWrite).toBe(false);
      expect(material.opacity).toBeLessThanOrEqual(0.25);
    });
  });

  it('frees its geometries and materials', () => {
    const other = buildJezisek();
    expect(() => {
      other.dispose();
    }).not.toThrow();
  });
});
