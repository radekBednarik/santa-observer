import { describe, expect, it } from 'vitest';
import {
  createPopTracker,
  flatGiftsVisible,
  giftColourIndex,
  giftColours,
  GIFT_COLOUR_COUNT,
  POP_DURATION_MS,
  POP_PEAK,
} from './giftMarkers.ts';
import { SOFT_WRAPPING } from './model/gifts.ts';

describe('giftColourIndex (specs/011 FR-003)', () => {
  it('picks a fixed colour from the stop place in the route', () => {
    expect(GIFT_COLOUR_COUNT).toBeGreaterThanOrEqual(4);
    expect(giftColourIndex(0)).toBe(0);
    expect(giftColourIndex(GIFT_COLOUR_COUNT + 2)).toBe(2);
    expect(giftColourIndex(339)).toBe(339 % GIFT_COLOUR_COUNT);
  });

  it('gives every colour a contrasting ribbon', () => {
    const colours = giftColours();
    expect(colours).toHaveLength(GIFT_COLOUR_COUNT);
    for (const { paper, ribbon } of colours) expect(ribbon).not.toBe(paper);
  });
});

describe('flatGiftsVisible (specs/011 Clarifications)', () => {
  it('shows the pictures in 2D and in 3D until the 3D gifts are drawn', () => {
    expect(flatGiftsVisible('idle', '2d')).toBe(true);
    expect(flatGiftsVisible('ready', '2d')).toBe(true);
    expect(flatGiftsVisible('loading', '3d')).toBe(true);
    expect(flatGiftsVisible('ready', '3d')).toBe(false);
    expect(flatGiftsVisible('failed', '3d')).toBe(true);
  });
});

describe('createPopTracker (specs/011 FR-005)', () => {
  it('pops the gift of a new arrival and ends the pop after its duration', () => {
    const pops = createPopTracker();
    pops.update(5, 0, true);
    expect(pops.active()).toEqual([]);
    const started = pops.update(6, 100, true);
    expect(started).toEqual([5]);
    expect(pops.active().map((p) => p.stopIndex)).toEqual([5]);
    expect(pops.scale(5, 100)).toBe(0);
    pops.update(6, 100 + POP_DURATION_MS + 1, true);
    expect(pops.active()).toEqual([]);
    expect(pops.scale(5, 100 + POP_DURATION_MS + 1)).toBe(1);
  });

  it('overshoots and settles', () => {
    const pops = createPopTracker();
    pops.update(0, 0, true);
    pops.update(1, 0, true);
    let peak = 0;
    for (let t = 0; t < POP_DURATION_MS; t += 10) peak = Math.max(peak, pops.scale(0, t));
    expect(peak).toBeGreaterThan(1.25);
    expect(peak).toBeLessThanOrEqual(POP_PEAK + 1e-9);
    expect(pops.scale(0, POP_DURATION_MS - 1)).toBeCloseTo(1, 1);
  });

  it('never starts a burst after a time jump', () => {
    const pops = createPopTracker();
    pops.update(10, 0, true);
    expect(pops.update(30, 16, true)).toEqual([]);
    expect(pops.active()).toEqual([]);
  });

  it('runs at most three pops, dropping the oldest', () => {
    const pops = createPopTracker();
    pops.update(0, 0, true);
    pops.update(2, 10, true);
    pops.update(4, 20, true);
    expect(pops.active().map((p) => p.stopIndex)).toEqual([1, 2, 3]);
    expect(pops.active()).toHaveLength(3);
  });

  it('does not pop under reduced motion or low quality', () => {
    const pops = createPopTracker();
    pops.update(0, 0, false);
    expect(pops.update(1, 10, false)).toEqual([]);
    expect(pops.active()).toEqual([]);
  });

  it('drops pops of stops that are no longer visited when time moves back', () => {
    const pops = createPopTracker();
    pops.update(3, 0, true);
    pops.update(5, 10, true);
    pops.update(4, 20, true);
    expect(pops.active().map((p) => p.stopIndex)).toEqual([3]);
  });

  it('starts nothing on the first frame', () => {
    const pops = createPopTracker();
    expect(pops.update(2, 0, true)).toEqual([]);
  });

  it('reports pops that ended', () => {
    const pops = createPopTracker();
    pops.update(0, 0, true);
    pops.update(1, 0, true);
    expect(pops.ended()).toEqual([]);
    pops.update(1, POP_DURATION_MS + 5, true);
    expect(pops.ended()).toEqual([0]);
    pops.update(1, POP_DURATION_MS + 20, true);
    expect(pops.ended()).toEqual([]);
  });
});

describe('gift colours per gift-bringer (specs/012 FR-014)', () => {
  it('gives Ježíšek four soft wrappings with gold or white ribbons', () => {
    const colours = giftColours('jezisek');
    expect(colours.map((c) => c.paper)).toEqual([...SOFT_WRAPPING]);
    for (const { ribbon } of colours) expect([0xffd166, 0xffffff]).toContain(ribbon);
    expect(giftColourIndex(6, 'jezisek')).toBe(2);
    expect(giftColourIndex(6)).toBe(0);
  });
});
