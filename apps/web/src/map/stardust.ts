// Ježíšek's flown path as golden stardust (specs/012 US4, research R5): a soft glowing ribbon,
// warm white in the middle and gold at its edges, with small four-pointed sparkles that twinkle
// and drift along it towards him. Painted as pixels for MapLibre's `line-pattern`, like the
// Christmas lights (lights.ts), so it keeps its on-screen size at every zoom and is animated by
// the same animator.
import { LIGHTS_HEIGHT, LIGHTS_WIDTH, type LightsFrame } from './lights.ts';

export const STARDUST_IMAGE = 'stardust';
/** Sparkle centres along the tile, 16 px apart, so they wrap across the tile edge. */
export const SPARKLE_X = [8, 24, 40, 56, 72, 88] as const;
const SPARKLE_Y = [14, 24, 17, 26, 15, 22] as const;

const CENTRE_Y = 20;
/** Ribbon half-height (device px) where it fades out completely. */
const RIBBON_HALF = 9;
const WARM_WHITE = [255, 247, 222] as const;
const GOLD = [255, 205, 96] as const;
const SPARKLE = [255, 255, 238] as const;
/** Fixed twinkle table, so frames are deterministic. */
const TWINKLE = [1, 0.85, 0.95, 0.8, 1, 0.9, 0.82] as const;

/** Brightness of sparkle `i` at `step`: one bright lead moving forward, a trailing glimmer. */
export function sparkleLevel(i: number, step: number, still: boolean): number {
  if (still) return 0.7;
  const n = SPARKLE_X.length;
  const lead = ((step % n) + n) % n;
  const base = i === lead ? 1 : i === (lead + n - 1) % n ? 0.55 : 0.3;
  return base * (TWINKLE[(step * 3 + i * 5) % TWINKLE.length] ?? 1);
}

export function stardustFrame(step: number, still: boolean): LightsFrame {
  const w = LIGHTS_WIDTH;
  const h = LIGHTS_HEIGHT;
  const rgb = new Float32Array(w * h * 3);
  const alpha = new Float32Array(w * h);
  const over = (x: number, y: number, c: readonly number[], a: number) => {
    if (a <= 0 || x < 0 || y < 0 || y >= h) return;
    const xi = ((x % w) + w) % w;
    const i = y * w + xi;
    const below = alpha[i] ?? 0;
    const out = a + below * (1 - a);
    for (let k = 0; k < 3; k++) {
      const top = c[k] ?? 0;
      const bottom = rgb[i * 3 + k] ?? 0;
      rgb[i * 3 + k] = (top * a + bottom * below * (1 - a)) / out;
    }
    alpha[i] = out;
  };

  // The ribbon: warm white core blending to gold, fading out towards its edges.
  for (let y = 0; y < h; y++) {
    const d = Math.abs(y + 0.5 - CENTRE_Y) / RIBBON_HALF;
    if (d >= 1) continue;
    const a = 0.92 * (1 - d * d) ** 1.5;
    const t = Math.min(1, d * 1.6);
    const colour = WARM_WHITE.map((c, k) => c + ((GOLD[k] ?? c) - c) * t);
    for (let x = 0; x < w; x++) over(x, y, colour, a);
  }

  // Sparkles: a soft glow and a four-pointed star, larger and brighter when lit.
  SPARKLE_X.forEach((sx, i) => {
    const level = sparkleLevel(i, step, still);
    const sy = SPARKLE_Y[i] ?? CENTRE_Y;
    const arm = 2 + 4 * level;
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const r = Math.hypot(dx, dy);
        if (r < 4.5) over(sx + dx, sy + dy, GOLD, 0.45 * level * (1 - r / 4.5) ** 2);
        const onArm = (dx === 0 && Math.abs(dy) <= arm) || (dy === 0 && Math.abs(dx) <= arm);
        if (onArm) {
          const along = Math.abs(dx) + Math.abs(dy);
          over(sx + dx, sy + dy, SPARKLE, level * Math.max(0, 1 - along / (arm + 1)));
        }
      }
    }
  });

  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(rgb[i * 3 + k] ?? 0);
    data[i * 4 + 3] = Math.round((alpha[i] ?? 0) * 255);
  }
  return { width: w, height: h, data };
}

/** Frames repeat every 42 steps (6 lead positions × 7 twinkles): paint each once. */
const FRAME_PERIOD = 42;
const cache = new Map<number, LightsFrame>();

export function cachedStardustFrame(step: number, still: boolean): LightsFrame {
  const key = still ? -1 : ((step % FRAME_PERIOD) + FRAME_PERIOD) % FRAME_PERIOD;
  let frame = cache.get(key);
  if (!frame) {
    frame = stardustFrame(key < 0 ? 0 : key, still);
    cache.set(key, frame);
  }
  return frame;
}
