// The flown path as a string of Christmas lights (specs/011 US3, research R5). `lightsFrame`
// paints one tile of the line pattern (wire + four bulbs) as pixels; MapLibre repeats it along
// the path at a fixed on-screen size, so bulbs stay evenly spaced at every zoom. The animator
// swaps frames in place: the lit bulb chases along the pattern's +x, which is the direction the
// path is drawn in (from home to Santa), so the lights run towards him.

/** Pattern tile in device pixels (pixel ratio 2): 48 × 20 CSS px. */
export const LIGHTS_WIDTH = 96;
export const LIGHTS_HEIGHT = 40;
export const LIGHTS_PIXEL_RATIO = 2;
export const LIGHTS_IMAGE = 'lights';
/** Four changes a second (FR-018: at least two). */
export const LIGHTS_STEP_MS = 250;
/** Bulb centres along the tile; also 24 px apart across the tile edge. */
export const BULB_X = [12, 36, 60, 84] as const;

const BULB_Y = 25;
const BULB_RX = 5.5;
const BULB_RY = 7.5;
const HALO_R = 15;
/** Red, green, gold, blue. */
const BULB_COLOURS = [
  [255, 48, 48],
  [40, 220, 90],
  [255, 200, 20],
  [40, 140, 255],
] as const;
const WIRE = [18, 92, 44] as const;
const SOCKET = [30, 60, 34] as const;
/** Per-bulb twinkle, a fixed table so frames are deterministic. */
const TWINKLE = [1, 0.9, 0.97, 0.86, 1, 0.92, 0.88] as const;

/** Wire height at x: a gentle droop between bulbs, period 24 px so the tile wraps seamlessly. */
export function wireY(x: number): number {
  return 13 + 3 * Math.cos((2 * Math.PI * (x - 12)) / 24);
}

export interface LightsFrame {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Brightness of bulb `bulb` (0..3) at `step`: the lead bulb, a trailing glow, the rest dim. */
function brightness(bulb: number, step: number, still: boolean): number {
  if (still) return 1;
  const lead = ((step % 4) + 4) % 4;
  const base = bulb === lead ? 1 : bulb === (lead + 3) % 4 ? 0.62 : 0.34;
  return base * (TWINKLE[(step * 3 + bulb * 5) % TWINKLE.length] ?? 1);
}

export function lightsFrame(step: number, still: boolean): LightsFrame {
  const w = LIGHTS_WIDTH;
  const h = LIGHTS_HEIGHT;
  // Straight-alpha float canvas, composited with "over".
  const rgb = new Float32Array(w * h * 3);
  const alpha = new Float32Array(w * h);
  const over = (x: number, y: number, c: readonly number[], a: number) => {
    if (a <= 0) return;
    const i = y * w + x;
    const below = alpha[i] ?? 0;
    const out = a + below * (1 - a);
    for (let k = 0; k < 3; k++) {
      const top = c[k] ?? 0;
      const bottom = rgb[i * 3 + k] ?? 0;
      rgb[i * 3 + k] = (top * a + bottom * below * (1 - a)) / out;
    }
    alpha[i] = out;
  };

  BULB_X.forEach((bx, bulb) => {
    const level = brightness(bulb, step, still);
    const colour = BULB_COLOURS[bulb] ?? BULB_COLOURS[0];
    // Soft halo, drawn first so the wire passes over it.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Nearest copy of the bulb across the tile edge, so halos wrap too.
        const dx = Math.min(Math.abs(x - bx), w - Math.abs(x - bx));
        const d = Math.hypot(dx, y - BULB_Y);
        if (d < HALO_R) over(x, y, colour, 0.5 * level * (1 - d / HALO_R) ** 2);
      }
    }
  });

  // The wire.
  for (let x = 0; x < w; x++) {
    const centre = wireY(x);
    for (let y = Math.floor(centre - 2); y <= Math.ceil(centre + 2); y++) {
      const cover = Math.max(0, Math.min(1, 1.6 - Math.abs(y - centre)));
      if (y >= 0 && y < h) over(x, y, WIRE, cover);
    }
  }

  BULB_X.forEach((bx, bulb) => {
    const level = brightness(bulb, step, still);
    const colour = BULB_COLOURS[bulb] ?? BULB_COLOURS[0];
    // Socket from the wire down to the bulb.
    for (let y = Math.floor(wireY(bx)); y < BULB_Y - BULB_RY + 2; y++) {
      for (let x = bx - 2; x <= bx + 2; x++) over(x, y, SOCKET, 1);
    }
    // The glass: lit colour, dimmed when off, with a small highlight.
    const lit = colour.map((c) => c * (0.3 + 0.7 * level));
    for (let y = Math.floor(BULB_Y - BULB_RY); y <= Math.ceil(BULB_Y + BULB_RY); y++) {
      for (let x = Math.floor(bx - BULB_RX); x <= Math.ceil(bx + BULB_RX); x++) {
        const e = ((x - bx) / BULB_RX) ** 2 + ((y - BULB_Y) / BULB_RY) ** 2;
        if (e > 1.15) continue;
        const edge = Math.max(0, Math.min(1, (1.15 - e) / 0.3));
        const shine = Math.max(0, 1 - Math.hypot(x - (bx - 2), y - (BULB_Y - 3)) / 3) * level;
        over(
          x,
          y,
          lit.map((c) => c + (255 - c) * shine * 0.8),
          edge,
        );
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

/** Frames repeat every 28 steps (4 chase positions × 7 twinkles): paint each once. */
const FRAME_PERIOD = 28;
const cache = new Map<number, LightsFrame>();

export function cachedLightsFrame(step: number, still: boolean): LightsFrame {
  const key = still ? -1 : ((step % FRAME_PERIOD) + FRAME_PERIOD) % FRAME_PERIOD;
  let frame = cache.get(key);
  if (!frame) {
    frame = lightsFrame(key < 0 ? 0 : key, still);
    cache.set(key, frame);
  }
  return frame;
}

export interface LightsAnimator {
  /** High quality animates; low quality (reduced motion, slow device) shows one still frame. */
  setQuality(quality: 'high' | 'low'): void;
  dispose(): void;
}

export function createLightsAnimator(options: {
  setFrame: (step: number, still: boolean) => void;
  /** Call `fn` every `ms`; returns a cancel function. */
  schedule: (fn: () => void, ms: number) => () => void;
}): LightsAnimator {
  let cancel: (() => void) | null = null;
  let still = false;
  let disposed = false;
  let step = 0;
  const stop = () => {
    cancel?.();
    cancel = null;
  };
  return {
    setQuality(quality) {
      if (disposed) return;
      if (quality === 'high') {
        still = false;
        if (cancel) return;
        options.setFrame(step, false);
        cancel = options.schedule(() => {
          step++;
          options.setFrame(step, false);
        }, LIGHTS_STEP_MS);
        return;
      }
      stop();
      if (still) return;
      still = true;
      options.setFrame(0, true);
    },
    dispose() {
      disposed = true;
      stop();
    },
  };
}
