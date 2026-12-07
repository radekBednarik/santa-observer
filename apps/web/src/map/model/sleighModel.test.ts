import { Box3, Mesh, TubeGeometry, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { RELEASE_POINT } from './gifts.ts';
import { teamLayout } from './layout.ts';
import { buildSleigh, SLEIGH_PARTS, sleighAnchors } from './sleighModel.ts';

const layout = teamLayout();
const anchors = sleighAnchors(layout);
const sleighBack = layout.sleigh.position[2] - layout.sleigh.scale / 2;
const sleighFront = layout.sleigh.position[2] + layout.sleigh.scale / 2;

const box = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};

describe('sleighAnchors (specs/011 data-model "SleighAnchors")', () => {
  it('seats Santa on the bench, in front of the sack', () => {
    expect(anchors.hip[1]).toBeGreaterThanOrEqual(anchors.benchTop[1]);
    expect(anchors.sackCentre[2]).toBeLessThan(anchors.hip[2]);
  });

  it('runs the reins forward from his hands to the harness', () => {
    for (const side of ['left', 'right'] as const) {
      expect(anchors.hands[side][2]).toBeGreaterThan(anchors.sackCentre[2]);
      expect(anchors.harness[side][2]).toBeGreaterThan(anchors.hands[side][2]);
      expect(anchors.harness[side]).toEqual(layout.harness[side]);
    }
    expect(anchors.hands.left[0]).toBeGreaterThan(0);
    expect(anchors.hands.right[0]).toBeLessThan(0);
  });

  it('keeps Santa and the sack within the sleigh', () => {
    for (const point of [anchors.hip, anchors.sackCentre, anchors.benchTop]) {
      expect(point[2]).toBeGreaterThan(sleighBack);
      expect(point[2]).toBeLessThan(sleighFront);
    }
  });

  it('drops falling gifts from the top of the sack', () => {
    expect(RELEASE_POINT[2]).toBeCloseTo(anchors.sackTop[2], 6);
    expect(RELEASE_POINT[1]).toBeCloseTo(anchors.sackTop[1], 6);
  });
});

describe('buildSleigh (specs/011 FR-008 to FR-011)', () => {
  const sleigh = buildSleigh(layout);
  const part = (name: string) => {
    const found = sleigh.root.getObjectByName(name);
    if (!found) throw new Error(`missing part ${name}`);
    return found;
  };

  it('has every part of a classic sleigh with Santa, reins and a sack', () => {
    expect(SLEIGH_PARTS).toEqual(['sleigh-body', 'runners', 'bench', 'santa', 'reins', 'sack']);
    expect(sleigh.root.children.map((child) => child.name)).toEqual([...SLEIGH_PARTS]);
  });

  it('builds Santa above the runners and in front of the sack', () => {
    const santa = box(part('santa'));
    const sack = box(part('sack'));
    expect(santa.min.z).toBeGreaterThan(sack.max.z - 0.002);
    expect(santa.max.y).toBeGreaterThan(box(part('bench')).max.y);
    expect(sack.max.y).toBeGreaterThan(box(part('bench')).max.y);
  });

  it('runs each rein from a hand to a harness point', () => {
    const reins = part('reins').children.filter((child): child is Mesh => child instanceof Mesh);
    expect(reins).toHaveLength(2);
    const ends = reins.map((rein) => {
      const geometry = rein.geometry;
      if (!(geometry instanceof TubeGeometry)) throw new Error('a rein is not a tube');
      const path = geometry.parameters.path;
      return [path.getPoint(0), path.getPoint(1)] as const;
    });
    const near = (a: Vector3, b: readonly number[]) => a.distanceTo(new Vector3(...b)) < 0.01;
    for (const side of ['left', 'right'] as const) {
      expect(
        ends.some(
          ([start, end]) => near(start, anchors.hands[side]) && near(end, anchors.harness[side]),
        ),
      ).toBe(true);
    }
  });

  it('has runners that curl up at the front, ahead of the body', () => {
    const runners = box(part('runners'));
    const body = box(part('sleigh-body'));
    expect(runners.min.y).toBeLessThan(body.min.y);
    expect(runners.max.z).toBeGreaterThan(body.max.z - 0.02);
  });

  it('frees its GPU resources', () => {
    const built = buildSleigh(layout);
    expect(() => {
      built.dispose();
    }).not.toThrow();
  });
});
