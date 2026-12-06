// Display-only animation of the sleigh team (FR-009, FR-010): driven by the frame clock, never by
// the journey simulation. Low quality (reduced motion or a slow device) holds a still pose.
import type { Quality } from '../quality.ts';

export interface AnimationFrame {
  /** Seconds into the reindeer's gallop clip. */
  clipTime: number;
  /** Vertical sleigh offset, as a fraction of the team length. */
  bob: number;
  /** Rudolph's nose glow strength, 0..1. */
  noseGlow: number;
}

const BOB_AMPLITUDE = 0.04;
const BOB_PERIOD_MS = 1600;
const GLOW_PERIOD_MS = 1200;
const GLOW_MIN = 0.65;

const STILL: AnimationFrame = { clipTime: 0, bob: 0, noseGlow: 1 };

export function animationFrame(quality: Quality, tMs: number): AnimationFrame {
  if (quality === 'low') return STILL;
  const wave = (period: number) => Math.sin((2 * Math.PI * tMs) / period);
  return {
    clipTime: tMs / 1000,
    bob: BOB_AMPLITUDE * wave(BOB_PERIOD_MS),
    noseGlow: (1 + GLOW_MIN) / 2 + ((1 - GLOW_MIN) / 2) * wave(GLOW_PERIOD_MS),
  };
}
