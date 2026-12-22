import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import {
  ANGEL_CARRIER_PARTS,
  BIPLANE_PARTS,
  buildAngelCarriers,
  buildBiplane,
  buildDrinkMug,
  disposeTree,
  type BuiltHelper,
} from './helperModel.ts';

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};
const named = (helper: BuiltHelper, name: string) => {
  const found = helper.root.getObjectByName(name);
  if (!found) throw new Error(`missing part ${name}`);
  return found;
};

describe.each([
  ['biplane', buildBiplane, BIPLANE_PARTS as readonly string[]],
  ['angel carriers', buildAngelCarriers, ANGEL_CARRIER_PARTS as readonly string[]],
])('%s (specs/016 research R6)', (_, build, parts) => {
  const helper = build();

  it('reports and contains every named part', () => {
    expect(helper.parts).toEqual([...parts]);
    for (const name of parts) expect(named(helper, name)).toBeTruthy();
  });

  it('sits above its origin with the basket tucked under it when up', () => {
    helper.setPose({ basketDrop: 0, dropLength: 0.7 });
    const basket = box(named(helper, 'basket'));
    expect(basket.max.y).toBeLessThanOrEqual(0.01);
    expect(basket.min.y).toBeGreaterThan(-0.1);
  });

  it('lowers the basket by dropLength · basketDrop, the rope or ribbons reaching it', () => {
    helper.setPose({ basketDrop: 0.5, dropLength: 0.7 });
    const half = box(named(helper, 'basket'));
    expect(half.max.y).toBeCloseTo(-0.35, 2);
    helper.setPose({ basketDrop: 1, dropLength: 0.7 });
    const down = box(named(helper, 'basket'));
    expect(down.max.y).toBeCloseTo(-0.7, 2);
    const line = box(named(helper, parts.includes('rope') ? 'rope' : 'ribbons'));
    expect(line.min.y).toBeLessThanOrEqual(-0.69);
    expect(line.max.y).toBeGreaterThanOrEqual(0);
  });

  it('is small next to the team (one unit long)', () => {
    helper.setPose({ basketDrop: 0, dropLength: 0.7 });
    const size = box(helper.root).getSize(box(helper.root).min.clone());
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(0.6);
    expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.2);
  });

  it('moves with time, and not when still', () => {
    const snapshot = () => {
      const values: number[] = [];
      helper.root.traverse((o) => {
        values.push(o.rotation.x, o.rotation.y, o.rotation.z);
        // The angels' wings bend (specs/025).
        if (o instanceof Mesh) values.push(...(o as Mesh).geometry.getAttribute('position').array);
      });
      return values;
    };
    helper.animate(0.1, false);
    const a = snapshot();
    helper.animate(0.27, false);
    expect(snapshot()).not.toEqual(a);
    helper.animate(0.27, true);
    const b = snapshot();
    helper.animate(1.3, true);
    expect(snapshot()).toEqual(b);
  });

  it('frees its resources', () => {
    expect(() => {
      build().dispose();
    }).not.toThrow();
  });
});

describe('buildBiplane', () => {
  it('has a wingspan of about half a team length', () => {
    const plane = buildBiplane();
    const wings = box(named(plane, 'wings')).getSize(box(plane.root).min.clone());
    expect(wings.x).toBeGreaterThan(0.4);
    expect(wings.x).toBeLessThan(0.6);
  });
});

describe('buildDrinkMug', () => {
  it('is a small mug, about 0.06 units, with a different drink per bringer', () => {
    const colours = (kind: 'santa' | 'jezisek') => {
      const mug = buildDrinkMug(kind);
      const size = box(mug).getSize(box(mug).min.clone());
      expect(size.y).toBeGreaterThan(0.05);
      expect(size.y).toBeLessThan(0.08);
      const found = new Set<number>();
      mug.traverse((o) => {
        if (o instanceof Mesh)
          found.add((o.material as { color: { getHex(): number } }).color.getHex());
      });
      expect(() => {
        disposeTree(mug);
      }).not.toThrow();
      return found;
    };
    const eggnog = colours('santa');
    const cocoa = colours('jezisek');
    expect([...eggnog].sort()).not.toEqual([...cocoa].sort());
  });
});
