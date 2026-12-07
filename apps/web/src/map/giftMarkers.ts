// Gifts on visited cities (specs/011 US1): which colour each city's gift has, when the flat
// pictures show, and which arrivals "pop". Pure and display only (FR-029): it reads the visited
// count the journey already computes and never feeds back into it.
import type { Bringer, View } from '@santa/core';
import { ribbonFor, WRAPPING, wrappingFor } from './model/gifts.ts';
import { santaIconVisible, type Presentation } from './model/presentation.ts';

export const GIFT_COLOUR_COUNT = WRAPPING.length;

const GOLD_RIBBON = 0xffd166;
const RED_RIBBON = 0xd62839;
const GOLD_PAPER = 0xd4a017;
const WHITE_PAPER = 0xf4f4f4;

export interface GiftColour {
  paper: number;
  ribbon: number;
}

/**
 * The wrapping of each colour index. Santa: gold ribbon, red on gold or white paper. Ježíšek
 * (specs/012 FR-014): white, cream, gold and ivory with gold ribbons, white on the gold paper.
 */
export function giftColours(bringer: Bringer = 'santa'): GiftColour[] {
  if (bringer === 'jezisek') {
    return wrappingFor(bringer).map((paper) => ({ paper, ribbon: ribbonFor(bringer, paper, 0) }));
  }
  return WRAPPING.map((paper) => ({
    paper,
    ribbon: paper === GOLD_PAPER || paper === WHITE_PAPER ? RED_RIBBON : GOLD_RIBBON,
  }));
}

/** Same city, same colour, for every visitor (FR-003), from the gift-bringer's palette. */
export function giftColourIndex(stopIndex: number, bringer: Bringer = 'santa'): number {
  return stopIndex % wrappingFor(bringer).length;
}

/** Flat gift pictures show wherever the flat sleigh does: 2D, and 3D until the model is ready. */
export function flatGiftsVisible(presentation: Presentation, view: View): boolean {
  return santaIconVisible(presentation, view);
}

export const POP_DURATION_MS = 700;
export const POP_PEAK = 1.35;
/** A rise of more arrivals than this in one frame is a time jump: no pops (spec Clarifications). */
export const MAX_POPS = 3;
const PEAK_AT = 0.45;

export interface Pop {
  stopIndex: number;
  startMs: number;
}

export interface PopTracker {
  /**
   * Feed the visited count each frame; `animate` is false under reduced motion or low quality.
   * Returns the stops whose pop started this frame.
   */
  update(visited: number, nowMs: number, animate: boolean): number[];
  /** Running pops, oldest first. */
  active(): readonly Pop[];
  /** Stops whose pop ended (or was dropped) during the last update. */
  ended(): readonly number[];
  /** Size factor of a stop's gift: 1 unless popping. */
  scale(stopIndex: number, nowMs: number): number;
}

const easeOut = (u: number) => 1 - (1 - u) * (1 - u);

/** 0 → POP_PEAK at 45% → 1, for u in [0, 1]. */
function popCurve(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < PEAK_AT) return POP_PEAK * easeOut(u / PEAK_AT);
  return 1 + (POP_PEAK - 1) * (1 - easeOut((u - PEAK_AT) / (1 - PEAK_AT)));
}

export function createPopTracker(): PopTracker {
  let visitedCount: number | null = null;
  let pops: Pop[] = [];
  let ended: number[] = [];

  return {
    update(visited, nowMs, animate) {
      ended = [];
      const keep = (pop: Pop) => {
        const alive = pop.stopIndex < visited && nowMs - pop.startMs <= POP_DURATION_MS;
        if (!alive) ended.push(pop.stopIndex);
        return alive;
      };
      pops = pops.filter(keep);
      const started: number[] = [];
      const rise = visitedCount === null ? 0 : visited - visitedCount;
      if (animate && visitedCount !== null && rise > 0 && rise <= MAX_POPS) {
        for (let i = visitedCount; i < visited; i++) {
          pops.push({ stopIndex: i, startMs: nowMs });
          started.push(i);
        }
        while (pops.length > MAX_POPS) {
          const dropped = pops.shift();
          if (dropped) ended.push(dropped.stopIndex);
        }
      }
      visitedCount = visited;
      return started;
    },
    active: () => pops,
    ended: () => ended,
    scale(stopIndex, nowMs) {
      const pop = pops.find((p) => p.stopIndex === stopIndex);
      return pop ? popCurve((nowMs - pop.startMs) / POP_DURATION_MS) : 1;
    },
  };
}
