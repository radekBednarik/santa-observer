import { BoxGeometry, Mesh, MeshBasicMaterial, type BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import {
  angelBeat,
  bendyWing,
  gooseBeat,
  storkBeat,
  wingSlope,
  type WingBeat,
} from './bendyWing.ts';

const beat = (phase: number, over: Partial<WingBeat> = {}): WingBeat => ({
  phase,
  strength: 1,
  amplitude: 0.6,
  lag: 1.5,
  fold: 0.5,
  rest: 0,
  ...over,
});
const phases = Array.from({ length: 200 }, (_, i) => (i / 200) * 2 * Math.PI);
const peak = (s: number) =>
  phases.reduce((best, p) =>
    wingSlope(beat(p, { fold: 0 }), s) > wingSlope(beat(best, { fold: 0 }), s) ? p : best,
  );

describe('wingSlope (specs/025 FR-016)', () => {
  it('rolls outwards: the tip reaches its highest slope after the shoulder', () => {
    expect(peak(0.5)).toBeGreaterThan(peak(0) + 0.3);
    expect(peak(1)).toBeGreaterThan(peak(0.5) + 0.3);
  });

  it('folds the tip on the upstroke only', () => {
    // The shoulder slope rises around phase 0 (upstroke) and falls around π (downstroke).
    const drop = (p: number) =>
      wingSlope(beat(p, { fold: 0, lag: 0 }), 1) - wingSlope(beat(p, { lag: 0 }), 1);
    expect(drop(0)).toBeGreaterThan(0.3);
    expect(drop(Math.PI)).toBeCloseTo(0, 9);
  });

  it('holds the rest slope when not beating', () => {
    for (const s of [0, 0.5, 1]) {
      expect(wingSlope(beat(1, { strength: 0, rest: 0.2 }), s)).toBeCloseTo(0.2, 9);
    }
  });
});

describe('beats (FR-017 to FR-019)', () => {
  const strengths = (at: (t: number) => WingBeat) =>
    Array.from({ length: 300 }, (_, i) => at(i * 0.05).strength);

  it('lets the stork glide between groups of beats', () => {
    const s = strengths((t) => storkBeat(t, false));
    expect(Math.max(...s)).toBeCloseTo(1, 6);
    expect(Math.min(...s)).toBe(0);
  });

  it('keeps the geese beating, each at its own moment', () => {
    expect(Math.min(...strengths((t) => gooseBeat(t, 0, false)))).toBe(1);
    expect(gooseBeat(1, 0, false).phase).not.toBeCloseTo(gooseBeat(1, 1, false).phase, 1);
  });

  it('holds every wing still when asked to', () => {
    for (const at of [
      storkBeat,
      angelBeat,
      (t: number, still: boolean) => gooseBeat(t, 2, still),
    ]) {
      expect(at(0.3, true)).toEqual(at(7.9, true));
      expect(at(0.3, true).strength).toBe(0);
    }
  });
});

describe('bendyWing', () => {
  const build = (side: 1 | -1) => {
    const material = new MeshBasicMaterial();
    const flat = new BoxGeometry(1, 0.02, 0.3, 20, 1, 1).translate(0.5, 0, 0);
    const wing = bendyWing({
      parts: [{ geometry: flat, colour: 0 }],
      span: 1,
      side,
      make: (geometry) => new Mesh(geometry, material),
    });
    return { wing, geometry: (wing.group.children[0] as Mesh).geometry };
  };
  const points = (geometry: ReturnType<typeof build>['geometry'], name = 'position') => {
    const a = geometry.getAttribute(name);
    return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)] as const);
  };

  it('is flat at rest and curved in a beat, keeping its length', () => {
    const { wing, geometry } = build(1);
    wing.bend(beat(0, { strength: 0 }));
    expect(Math.max(...points(geometry).map((p) => Math.abs(p[1])))).toBeLessThan(0.02);
    wing.bend(beat(2.2));
    // The middle line: distance along the curve stays the span, the chord gets shorter.
    const middle = points(geometry).filter((p) => p[2] > 0 && p[1] > -9);
    const tip = middle.reduce((a, b) => (Math.hypot(a[0], a[1]) > Math.hypot(b[0], b[1]) ? a : b));
    expect(Math.hypot(tip[0], tip[1])).toBeLessThan(1.02);
    expect(Math.hypot(tip[0], tip[1])).toBeGreaterThan(0.8);
    expect(Math.abs(tip[1])).toBeGreaterThan(0.1);
  });

  it('mirrors the right wing, with its faces still turned outwards', () => {
    const left = build(1);
    const right = build(-1);
    left.wing.bend(beat(1));
    right.wing.bend(beat(1));
    const l = points(left.geometry);
    points(right.geometry).forEach((p, i) => {
      expect(p[0]).toBeCloseTo(-(l[i]?.[0] ?? 9), 6);
      expect(p[1]).toBeCloseTo(l[i]?.[1] ?? 9, 6);
    });
    const [a, b] = [left.geometry.getIndex(), right.geometry.getIndex()];
    expect([b?.getX(0), b?.getX(1), b?.getX(2)]).toEqual([a?.getX(0), a?.getX(2), a?.getX(1)]);
  });

  it('keeps unit normals', () => {
    const { wing, geometry } = build(-1);
    wing.bend(beat(2.2));
    for (const n of points(geometry, 'normal')) expect(Math.hypot(...n)).toBeCloseTo(1, 5);
  });

  it('does not touch the geometry while the beat stays the same', () => {
    const { wing, geometry } = build(1);
    const version = () => (geometry.getAttribute('position') as BufferAttribute).version;
    wing.bend(beat(1, { strength: 0, rest: 0.2 }));
    const before = version();
    wing.bend(beat(2, { strength: 0, rest: 0.2 }));
    expect(version()).toBe(before);
    wing.bend(beat(2, { strength: 0, rest: 0.3 }));
    expect(version()).toBeGreaterThan(before);
  });
});
