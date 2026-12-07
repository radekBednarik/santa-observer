// Gentle snowfall over the page (specs/011 FR-025, research R6). Pure: a seeded set of flakes and
// an in-place step, so the canvas loop allocates nothing per frame and tests are deterministic.
import { mulberry32 } from '../map/model/gifts.ts';

export interface Flake {
  x: number;
  y: number;
  /** Radius in CSS px (1 to 3: 2 to 6 px across). */
  r: number;
  /** Fall speed in CSS px per second. */
  speed: number;
  /** Sideways sway amplitude (px) and phase. */
  sway: number;
  phase: number;
  alpha: number;
}

/** A frame step longer than this (tab switch, slow frame) moves the snow no further. */
export const MAX_STEP_MS = 100;
const NARROW = 600;

export function flakeCount(width: number): number {
  return width < NARROW ? 40 : 80;
}

export function createFlakes(seed: number, width: number, height: number): Flake[] {
  const rng = mulberry32(seed);
  return Array.from({ length: flakeCount(width) }, () => {
    const crossingS = 8 + rng() * 8;
    return {
      x: rng() * width,
      y: rng() * height,
      r: 1 + rng() * 2,
      speed: height / crossingS,
      sway: 4 + rng() * 10,
      phase: rng() * Math.PI * 2,
      alpha: 0.45 + rng() * 0.45,
    };
  });
}

/** Advance every flake by `dtMs` (capped); flakes leaving the bottom come back at the top. */
export function stepFlakes(flakes: Flake[], dtMs: number, width: number, height: number): void {
  const dt = Math.min(Math.max(dtMs, 0), MAX_STEP_MS) / 1000;
  for (const f of flakes) {
    f.y += f.speed * dt;
    f.phase += dt * 0.8;
    if (f.y > height + f.r) {
      f.y -= height + f.r * 2;
      // A new column, derived from the old one so no randomness is needed per frame.
      f.x = (f.x * 7.31 + f.sway * 13.7) % Math.max(width, 1);
    }
  }
}

/** Horizontal position including the sway, for drawing. */
export const flakeX = (f: Flake) => f.x + Math.sin(f.phase) * f.sway;
