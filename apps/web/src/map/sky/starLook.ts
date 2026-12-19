// How a star looks (specs/023 research R7): subtle and natural. Brightness and size grow with
// the catalogue brightness, colours follow the B−V index (muted towards white) and about one star
// in five twinkles gently. Pure and deterministic; the sky layer bakes these into its buffers.

/** Magnitude range mapped onto the look: Sirius (−1.46) is the brightest, 6.0 the faintest. */
const BRIGHTEST = -1.5;
const FAINTEST = 6.0;
/** Share of white mixed into a star's colour, so colours stay natural. */
const WHITE_MIX = 0.4;
/** Share of stars that twinkle, and their cycle (seconds) and depth. */
const TWINKLE_SHARE = 0.2;
const TWINKLE_MIN_S = 2;
const TWINKLE_MAX_S = 6;
export const TWINKLE_DEPTH = 0.25;

/** 0 for the faintest star kept, 1 for Sirius and brighter. */
const brightness = (vmag: number) =>
  Math.min(1, Math.max(0, (FAINTEST - vmag) / (FAINTEST - BRIGHTEST)));

/** Diameter in CSS pixels (before the device pixel ratio). */
export function starSize(vmag: number): number {
  return 1.3 + 2.2 * brightness(vmag) ** 1.5;
}

/** Opacity of the star's core. */
export function starAlpha(vmag: number): number {
  return 0.3 + 0.7 * brightness(vmag) ** 1.2;
}

/** Blackbody colour (sRGB 0…1) of a temperature, Tanner Helland's fit. */
function blackbody(kelvin: number): [number, number, number] {
  const t = kelvin / 100;
  const clamp = (value: number) => Math.min(255, Math.max(0, value)) / 255;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g =
    t <= 66
      ? 99.4708025861 * Math.log(t) - 161.1195681661
      : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp(r), clamp(g), clamp(b)];
}

/** A star's colour from its B−V index: Ballesteros (2012) temperature, blackbody, muted. */
export function starColor(bv: number): [number, number, number] {
  const index = Math.min(3, Math.max(-0.4, bv));
  const kelvin = 4600 * (1 / (0.92 * index + 1.7) + 1 / (0.92 * index + 0.62));
  const [r, g, b] = blackbody(kelvin);
  const mute = (channel: number) => WHITE_MIX + (1 - WHITE_MIX) * channel;
  return [mute(r), mute(g), mute(b)];
}

/** Three fixed pseudo-random numbers in [0, 1) for a star index (integer hash, no randomness). */
function hash3(index: number): [number, number, number] {
  const next = (seed: number) => {
    let x = seed | 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  };
  const a = next(index + 0x9e3779b9);
  const b = next(a);
  const c = next(b);
  return [a / 2 ** 32, b / 2 ** 32, c / 2 ** 32];
}

/** A star's twinkle: period in seconds (0 for a steady star) and phase in radians. */
export function twinkle(index: number): { period: number; phase: number } {
  const [pick, speed, offset] = hash3(index);
  if (pick >= TWINKLE_SHARE) return { period: 0, phase: 0 };
  return {
    period: TWINKLE_MIN_S + (TWINKLE_MAX_S - TWINKLE_MIN_S) * speed,
    phase: 2 * Math.PI * offset,
  };
}

/** Brightness factor at time `t` (seconds): 1 for a steady star, 0.75…1 for a twinkling one. */
export function twinkleFactor(t: number, period: number, phase: number): number {
  if (period <= 0) return 1;
  return 1 - TWINKLE_DEPTH * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / period + phase));
}
