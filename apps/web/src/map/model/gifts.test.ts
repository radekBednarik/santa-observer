import { describe, expect, it } from 'vitest';
import {
  AT_STOP_RATE,
  createGiftPool,
  createPose,
  emissionRate,
  giftPose,
  giftPoseInto,
  MAX_RELEASES_PER_FRAME,
  mulberry32,
  OVER_LAND_RATE,
  releasePointFor,
  RELEASE_POINT,
  releasesBetween,
  SOFT_WRAPPING,
  spawnGift,
  WRAPPING,
  wrappingFor,
  type GiftSpec,
} from './gifts.ts';

const gift = (inFlight: boolean, reduced = false, seed = 7): GiftSpec =>
  spawnGift(mulberry32(seed), inFlight, reduced);

describe('mulberry32', () => {
  it('is deterministic per seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('emissionRate (FR-016, FR-020)', () => {
  it('drops a flurry at stops, a trickle over land, nothing over sea or at home', () => {
    expect(emissionRate({ phase: 'at-stop', overLand: false }, false)).toBe(AT_STOP_RATE);
    expect(emissionRate({ phase: 'in-flight', overLand: true }, false)).toBe(OVER_LAND_RATE);
    expect(emissionRate({ phase: 'in-flight', overLand: false }, false)).toBe(0);
    expect(emissionRate({ phase: 'pre-departure', overLand: false }, false)).toBe(0);
    expect(emissionRate({ phase: 'returned', overLand: false }, false)).toBe(0);
    expect(AT_STOP_RATE).toBeGreaterThan(OVER_LAND_RATE);
  });

  it('halves the rates for reduced motion', () => {
    expect(emissionRate({ phase: 'at-stop', overLand: false }, true)).toBe(AT_STOP_RATE / 2);
    expect(emissionRate({ phase: 'in-flight', overLand: true }, true)).toBe(OVER_LAND_RATE / 2);
  });
});

describe('releasesBetween', () => {
  it('counts grid instants of simulation time crossed since the last frame', () => {
    // 2 per second: releases at every 500 ms of simulation time.
    expect(releasesBetween(1000, 1499, 2)).toBe(0);
    expect(releasesBetween(1499, 1500, 2)).toBe(1);
    expect(releasesBetween(1000, 2000, 2)).toBe(2);
  });

  it('gives the same total however time is sliced into frames', () => {
    let sliced = 0;
    for (let t = 0; t < 10_000; t += 16) sliced += releasesBetween(t, t + 16, 1.5);
    expect(sliced).toBe(15); // 1.5 per second for 10 s
  });

  it('never catches up after a jump back or a long jump, and caps a frame', () => {
    expect(releasesBetween(null, 5000, 6)).toBe(0);
    expect(releasesBetween(5000, 4000, 6)).toBe(0);
    expect(releasesBetween(0, 61_000, 6)).toBe(0);
    expect(releasesBetween(0, 10_000, 6)).toBe(MAX_RELEASES_PER_FRAME);
    expect(releasesBetween(0, 10_000, 0)).toBe(0);
  });
});

describe('spawnGift (FR-017, FR-018)', () => {
  it('is deterministic for a seed and varies between gifts', () => {
    expect(gift(true, false, 3)).toEqual(gift(true, false, 3));
    const rng = mulberry32(9);
    const many = Array.from({ length: 30 }, () => spawnGift(rng, true, false));
    expect(new Set(many.map((g) => g.colour)).size).toBeGreaterThan(2);
    expect(new Set(many.map((g) => g.size)).size).toBe(30);
    for (const g of many) {
      expect(g.size).toBeGreaterThanOrEqual(0.045 * 0.8);
      expect(g.size).toBeLessThanOrEqual(0.045 * 1.3);
      expect(g.spinRate).toBeGreaterThanOrEqual(2);
      expect(g.spinRate).toBeLessThanOrEqual(6);
      expect(g.ribbon).not.toBe(g.colour);
    }
  });

  it('starts at the back of the sleigh', () => {
    const g = gift(true);
    expect(g.origin[2]).toBeLessThan(-0.4);
    expect(Math.abs(g.origin[0])).toBeLessThan(0.1);
  });

  it('streams back in flight and not when parked', () => {
    expect(gift(true).wind[2]).toBeLessThan(0);
    expect(gift(false).wind).toEqual([0, 0, 0]);
  });

  it('does not tumble and lives shorter with reduced motion', () => {
    const calm = gift(true, true);
    expect(calm.spinRate).toBe(0);
    expect(calm.lifetimeS).toBeLessThan(gift(true).lifetimeS);
  });
});

describe('giftPoseInto', () => {
  it('writes the same pose as giftPose into a reused object', () => {
    const g = gift(true);
    const out = createPose();
    expect(giftPoseInto(g, 1.2, out)).toBe(true);
    expect(out).toEqual(giftPose(g, 1.2));
    const before = { ...out, position: [...out.position] };
    expect(giftPoseInto(g, g.lifetimeS + 1, out)).toBe(false);
    expect(out).toEqual(before);
  });
});

describe('giftPose (FR-017)', () => {
  it('starts at the origin, whole and opaque', () => {
    const g = gift(true);
    const pose = giftPose(g, 0);
    expect(pose?.position).toEqual(g.origin);
    expect(pose?.opacity).toBe(1);
    expect(pose?.scale).toBe(1);
  });

  it('falls ever faster towards a terminal speed', () => {
    const g = gift(false);
    const ys = [0.5, 1, 1.5, 2, 2.5].map((t) => giftPose(g, t)?.position[1] ?? Number.NaN);
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThan(ys[i - 1]!);
    expect(ys.at(-1)!).toBeLessThan(g.origin[1] - 0.3);
  });

  it('drifts behind the sleigh in flight but not when parked', () => {
    const flying = gift(true);
    const parked = { ...flying, wind: [0, 0, 0] as const };
    const backFlying = flying.origin[2] - giftPose(flying, 2)!.position[2];
    const backParked = parked.origin[2] - giftPose(parked, 2)!.position[2];
    expect(backFlying).toBeGreaterThan(backParked + 0.3);
  });

  it('fades and shrinks to nothing, then expires (FR-017)', () => {
    const g = gift(true);
    const late = giftPose(g, g.lifetimeS * 0.95)!;
    expect(late.opacity).toBeLessThan(0.2);
    expect(late.scale).toBeLessThan(0.2);
    expect(giftPose(g, g.lifetimeS * 0.55)!.opacity).toBeLessThan(1);
    expect(giftPose(g, g.lifetimeS)).toBeNull();
    expect(giftPose(g, -0.1)).toBeNull();
  });

  it('spins with its rate', () => {
    const g = gift(true);
    expect(giftPose(g, 1)!.spinAngle).toBeCloseTo(g.spinRate, 10);
  });
});

describe('createGiftPool (FR-019)', () => {
  it('never holds more than its capacity and frees expired gifts', () => {
    const pool = createGiftPool(5);
    const rng = mulberry32(1);
    for (let i = 0; i < 20; i++) pool.release(spawnGift(rng, true, false), 0);
    expect(pool.active(0)).toHaveLength(5);
    expect(pool.released).toBe(5);
    expect(pool.active(10_000)).toHaveLength(0);
    pool.release(spawnGift(rng, true, false), 10_000);
    expect(pool.active(10_500)).toHaveLength(1);
    expect(pool.active(10_500)[0]!.ageS).toBeCloseTo(0.5, 10);
  });

  it('reuses slots, so a long night stays within capacity', () => {
    const pool = createGiftPool(3);
    const rng = mulberry32(2);
    for (let t = 0; t < 60_000; t += 100) {
      pool.release(spawnGift(rng, true, false), t);
      expect(pool.active(t).length).toBeLessThanOrEqual(3);
    }
  });

  it('can be emptied', () => {
    const pool = createGiftPool(3);
    pool.release(gift(true), 0);
    pool.clear();
    expect(pool.active(0)).toHaveLength(0);
  });

  it('counts and visits living gifts in place', () => {
    const pool = createGiftPool(4);
    pool.release(gift(true), 0);
    pool.release(gift(false), 1000);
    expect(pool.count(1500)).toBe(2);
    const seen: (number | null)[] = [];
    pool.forEachSlot(1500, (slot, g, ageS) => seen.push(g ? Math.round(ageS * 10) / 10 : null));
    expect(seen).toEqual([1.5, 0.5, null, null]);
    expect(pool.count(10_000)).toBe(0);
  });
});

describe('gifts per gift-bringer (specs/012 FR-013, research R4)', () => {
  const isColourful = (colour: number) => {
    const r = (colour >> 16) & 0xff;
    const g = (colour >> 8) & 0xff;
    const b = colour & 0xff;
    // White, cream, ivory and gold: red is the strongest channel or all are bright, blue weakest.
    return !(b >= r && b >= g) && !(g > r + 10);
  };

  it("keeps Santa's colourful paper and gives Ježíšek white, cream and gold", () => {
    expect(wrappingFor('santa')).toBe(WRAPPING);
    expect(SOFT_WRAPPING).toHaveLength(4);
    expect(wrappingFor('jezisek')).toBe(SOFT_WRAPPING);
    for (const paper of SOFT_WRAPPING) expect(isColourful(paper)).toBe(true);
  });

  it('wraps his falling gifts in the soft papers with gold or white ribbons only', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 60; i++) {
      const gift = spawnGift(rng, true, false, 'jezisek');
      expect(SOFT_WRAPPING).toContain(gift.colour);
      expect([0xffd166, 0xffffff]).toContain(gift.ribbon);
    }
  });

  it('drops his gifts from the cloud under his feet, Santa’s from the sack', () => {
    expect(releasePointFor('santa')).toEqual(RELEASE_POINT);
    const [x, y, z] = releasePointFor('jezisek');
    expect(Math.abs(x)).toBeLessThan(0.05);
    expect(Math.abs(z)).toBeLessThan(0.05);
    expect(y).toBeLessThan(0.15);
    const rng = mulberry32(3);
    const gift = spawnGift(rng, false, false, 'jezisek');
    expect(gift.origin[1]).toBeCloseTo(y, 6);
    expect(gift.origin[2]).toBeCloseTo(z, 6);
  });

  it("keeps Santa's gifts as before when no gift-bringer is given", () => {
    const a = spawnGift(mulberry32(11), true, false);
    const b = spawnGift(mulberry32(11), true, false, 'santa');
    expect(a).toEqual(b);
  });
});
