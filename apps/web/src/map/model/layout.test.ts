import { describe, expect, it } from 'vitest';
import { teamLayout, SOURCE } from './layout.ts';

const layout = teamLayout();
const front = (z: number, scale: number) => z + SOURCE.reindeer.front * scale;
const back = (z: number, scale: number) => z + SOURCE.reindeer.back * scale;

describe('teamLayout (FR-001, data-model.md "TeamLayout")', () => {
  it('has a sleigh and exactly nine reindeer', () => {
    expect(layout.reindeer).toHaveLength(9);
  });

  it('puts Rudolph alone in front, centred', () => {
    const [rudolph, ...team] = layout.reindeer;
    expect(rudolph?.position[0]).toBe(0);
    for (const r of team) expect(r.position[2]).toBeLessThan(rudolph?.position[2] ?? 0);
  });

  it('arranges the other eight in four pairs side by side, without overlapping', () => {
    const team = layout.reindeer.slice(1);
    const rows = new Map<number, number[]>();
    for (const r of team)
      rows.set(r.position[2], [...(rows.get(r.position[2]) ?? []), r.position[0]]);
    expect(rows.size).toBe(4);
    for (const xs of rows.values()) {
      expect(xs).toHaveLength(2);
      expect(xs[0]).toBeCloseTo(-(xs[1] ?? 0), 12);
      expect(Math.abs((xs[0] ?? 0) - (xs[1] ?? 0))).toBeGreaterThan(
        SOURCE.reindeer.width * layout.reindeerScale,
      );
    }
    const zs = [...rows.keys(), layout.reindeer[0]?.position[2] ?? 0].sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) {
      expect(back(zs[i] ?? 0, layout.reindeerScale)).toBeGreaterThan(
        front(zs[i - 1] ?? 0, layout.reindeerScale),
      );
    }
  });

  it('keeps every reindeer ahead of the sleigh', () => {
    const sleighFront = layout.sleigh.position[2] + layout.sleigh.scale / 2;
    for (const r of layout.reindeer)
      expect(back(r.position[2], r.scale)).toBeGreaterThan(sleighFront);
  });

  it('is one unit long, from the back of the sleigh to Rudolph, centred on the origin', () => {
    const sleighBack = layout.sleigh.position[2] - layout.sleigh.scale / 2;
    const rudolph = layout.reindeer[0];
    const rudolphFront = front(rudolph?.position[2] ?? 0, rudolph?.scale ?? 0);
    expect(sleighBack).toBeCloseTo(-0.5, 12);
    expect(rudolphFront).toBeCloseTo(0.5, 12);
  });

  it('ties the reins to the harness of the pair nearest the sleigh (specs/011 FR-010)', () => {
    const rearPair = layout.reindeer.slice(1).sort((a, b) => a.position[2] - b.position[2]);
    const [left, right] = [layout.harness.left, layout.harness.right];
    // +X is the team's left (layout.ts).
    const leftDeer = Math.max(rearPair[0]?.position[0] ?? 0, rearPair[1]?.position[0] ?? 0);
    expect(left[0]).toBeCloseTo(leftDeer, 12);
    expect(rearPair[0]?.position[2]).toBe(rearPair[1]?.position[2]);
    expect(right[0]).toBeCloseTo(-left[0], 12);
    expect(left[1]).toBeGreaterThan(0);
    // On the deer's back, between its tail and its nose.
    const deer = rearPair[0]!;
    expect(left[2]).toBeGreaterThan(back(deer.position[2], deer.scale));
    expect(left[2]).toBeLessThan(front(deer.position[2], deer.scale));
  });

  it('places the nose at the front of the reindeer head (source units)', () => {
    expect(layout.noseOffset[2]).toBeGreaterThan(0);
    expect(layout.noseOffset[2]).toBeLessThanOrEqual(SOURCE.reindeer.front);
    expect(layout.noseOffset[1]).toBeGreaterThan(0);
  });

  it('is the same every time (pure)', () => {
    expect(teamLayout()).toEqual(layout);
  });
});
