// Wrapped gifts falling from the 3D sleigh (specs/007 research R9). Pure: emission on a grid of
// simulation time, closed-form motion with gravity and air drag, a seeded look per gift, and a
// fixed-size pool. Display only: never feeds back into the journey (FR-022).
//
// Team space (layout.ts): one unit from the back of the sleigh to Rudolph's nose, +Z forward,
// +Y up, +X left; gifts stay in proportion to the sleigh at any zoom.
import type { JourneyState } from '@santa/core';
import { sleighAnchors } from './anchors.ts';
import { teamLayout, type Triple } from './layout.ts';
import type { Bringer } from '@santa/core';

/** Gifts per second of simulation time while parked at a stop. */
export const AT_STOP_RATE = 6;
/** Gifts per second of simulation time while flying over land. */
export const OVER_LAND_RATE = 1.5;
/** At most this many gifts start in one frame (fast previews never flood the scene). */
export const MAX_RELEASES_PER_FRAME = 4;
/** A frame step longer than this (or backwards) is a time jump: no catch-up burst. */
export const MAX_STEP_MS = 60_000;
/** Pool sizes (FR-019). */
export const MAX_GIFTS = 36;
export const MAX_GIFTS_LOW = 16;

const LIFETIME_S = 3;
const REDUCED_LIFETIME_S = 1.8;
/** Linear air drag (1/s) and gravity (team lengths/s²): terminal speed g/k ≈ 0.64 per second. */
const DRAG = 1.4;
const GRAVITY = 0.9;
/** Air streaming back past the flying sleigh, team lengths per second. */
const AIR_STREAM = -0.45;
const BASE_SIZE = 0.045;
/** Gifts leave from the top of Santa's sack (specs/011 FR-012), in team space. */
export const RELEASE_POINT: Triple = sleighAnchors(teamLayout()).sackTop;
const FADE_FROM = 0.5;
const SHRINK_FROM = 0.6;

/** Wrapping paper: red, green, blue, gold, purple, white. */
export const WRAPPING = [0xc8102e, 0x1e7b34, 0x1f4fa8, 0xd4a017, 0x7b2d8e, 0xf4f4f4] as const;
const GOLD_RIBBON = 0xffd166;
const WHITE_RIBBON = 0xffffff;
const RED_RIBBON = 0xd62839;

/** Ježíšek's softer wrapping (specs/012 FR-013, FR-014): white, cream, gold and ivory. */
export const SOFT_WRAPPING = [0xfaf7f0, 0xf3e5c0, 0xe0b84a, 0xfff4d6] as const;
const SOFT_GOLD = 0xe0b84a;

export function wrappingFor(bringer: Bringer): readonly number[] {
  return bringer === 'jezisek' ? SOFT_WRAPPING : WRAPPING;
}

/** The ribbon on a given paper: red on Santa's white, otherwise gold or white (by `pick`). */
export function ribbonFor(bringer: Bringer, paper: number, pick: number): number {
  if (bringer === 'jezisek') return paper === SOFT_GOLD ? WHITE_RIBBON : GOLD_RIBBON;
  return paper === 0xf4f4f4 ? RED_RIBBON : pick < 0.6 ? GOLD_RIBBON : WHITE_RIBBON;
}

/** Ježíšek's gifts float down from inside the cloud under his feet (jezisekModel.ts). */
export const JEZISEK_RELEASE_POINT: Triple = [0, 0.08, 0];

/** Where gifts leave the gift-bringer, in team space: Santa's sack, or Ježíšek's cloud. */
export function releasePointFor(bringer: Bringer): Triple {
  return bringer === 'jezisek' ? JEZISEK_RELEASE_POINT : RELEASE_POINT;
}

export interface GiftSpec {
  origin: Triple;
  velocity: Triple;
  /** Air velocity the gift settles into (drag pulls it towards this). */
  wind: Triple;
  /** Unit axis it tumbles about, and its starting orientation (Euler XYZ, radians). */
  spinAxis: Triple;
  startRotation: Triple;
  /** Radians per second; 0 for reduced motion. */
  spinRate: number;
  /** Edge length in team units. */
  size: number;
  colour: number;
  ribbon: number;
  lifetimeS: number;
}

export interface GiftPose {
  position: Triple;
  /** Tumble angle about `spinAxis`, radians. */
  spinAngle: number;
  scale: number;
  opacity: number;
}

/** Small, fast, seeded PRNG (Mulberry32), values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Gifts per second of simulation time for Santa's state (FR-016, FR-020). */
export function emissionRate(
  state: Pick<JourneyState, 'phase' | 'overLand'>,
  reducedMotion: boolean,
): number {
  const rate =
    state.phase === 'at-stop'
      ? AT_STOP_RATE
      : state.phase === 'in-flight' && state.overLand
        ? OVER_LAND_RATE
        : 0;
  return reducedMotion ? rate / 2 : rate;
}

/**
 * Releases due between two frames: one at every `1000 / rate` ms of simulation time crossed.
 * Tied to simulation time, so a given instant drops the same gifts however frames fall.
 */
export function releasesBetween(prevSimMs: number | null, nowSimMs: number, rate: number): number {
  if (prevSimMs === null || !(rate > 0)) return 0;
  const step = nowSimMs - prevSimMs;
  if (step <= 0 || step > MAX_STEP_MS) return 0;
  const interval = 1000 / rate;
  const crossed = Math.floor(nowSimMs / interval) - Math.floor(prevSimMs / interval);
  return Math.min(MAX_RELEASES_PER_FRAME, Math.max(0, crossed));
}

function unitVector(rng: () => number): Triple {
  // Uniform on the sphere.
  const z = rng() * 2 - 1;
  const angle = rng() * 2 * Math.PI;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(angle), r * Math.sin(angle), z];
}

/** A new gift tossed from the sack at the back of the sleigh: a small pop, sideways and backwards. */
export function spawnGift(
  rng: () => number,
  inFlight: boolean,
  reducedMotion: boolean,
  bringer: Bringer = 'santa',
): GiftSpec {
  const papers = wrappingFor(bringer);
  const colour = papers[Math.floor(rng() * papers.length)] ?? WRAPPING[0];
  // Santa's white paper takes no extra draw, so his sequence is unchanged (seeded tests).
  const ribbon =
    bringer === 'santa' && colour === 0xf4f4f4 ? RED_RIBBON : ribbonFor(bringer, colour, rng());
  const spin = 2 + rng() * 4;
  const [, releaseY, releaseZ] = releasePointFor(bringer);
  return {
    origin: [(rng() - 0.5) * 0.06, releaseY, releaseZ],
    // Tossed out over the back and sides, so the drop fans out and reads from above too.
    velocity: [(rng() - 0.5) * 0.6, 0.08 + rng() * 0.12, -0.1 - rng() * 0.3],
    wind: inFlight ? [0, 0, AIR_STREAM] : [0, 0, 0],
    spinAxis: unitVector(rng),
    startRotation: [rng() * 2 * Math.PI, rng() * 2 * Math.PI, rng() * 2 * Math.PI],
    spinRate: reducedMotion ? 0 : spin,
    size: BASE_SIZE * (0.8 + rng() * 0.5),
    colour,
    ribbon,
    lifetimeS: reducedMotion ? REDUCED_LIFETIME_S : LIFETIME_S,
  };
}

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** A reusable pose, written by `giftPoseInto` (no allocation per frame, FR-019). */
export interface MutableGiftPose {
  position: [number, number, number];
  spinAngle: number;
  scale: number;
  opacity: number;
}

export const createPose = (): MutableGiftPose => ({
  position: [0, 0, 0],
  spinAngle: 0,
  scale: 1,
  opacity: 1,
});

/** Where a gift is `ageS` seconds after release, or null once it has gone (closed form). */
export function giftPose(gift: GiftSpec, ageS: number): GiftPose | null {
  const pose = createPose();
  return giftPoseInto(gift, ageS, pose) ? pose : null;
}

/** `giftPose` writing into `out`; false (and `out` untouched) once the gift has gone. */
export function giftPoseInto(gift: GiftSpec, ageS: number, out: MutableGiftPose): boolean {
  if (!(ageS >= 0) || ageS >= gift.lifetimeS) return false;
  const decay = (1 - Math.exp(-DRAG * ageS)) / DRAG;
  const terminal = -GRAVITY / DRAG;
  const [ox, oy, oz] = gift.origin;
  const [vx, vy, vz] = gift.velocity;
  const [wx, , wz] = gift.wind;
  const t = ageS / gift.lifetimeS;
  out.position[0] = ox + wx * ageS + (vx - wx) * decay;
  out.position[1] = oy + terminal * ageS + (vy - terminal) * decay;
  out.position[2] = oz + wz * ageS + (vz - wz) * decay;
  out.spinAngle = gift.spinRate * ageS;
  out.scale = 1 - smoothstep((t - SHRINK_FROM) / (1 - SHRINK_FROM));
  out.opacity = 1 - smoothstep((t - FADE_FROM) / (1 - FADE_FROM));
  return true;
}

export interface ActiveGift {
  /** Pool slot, stable while the gift lives (for reusing meshes). */
  slot: number;
  gift: GiftSpec;
  ageS: number;
}

export interface GiftPool {
  /** Start a gift at `nowMs` (real time); ignored when every slot is busy. */
  release(gift: GiftSpec, nowMs: number): void;
  /** Living gifts at `nowMs`; expired ones free their slots. Allocates: for tests and tools. */
  active(nowMs: number): ActiveGift[];
  /** Number of living gifts at `nowMs` (frees expired slots; no allocation). */
  count(nowMs: number): number;
  /** Calls `visit` for every slot: the living gift and its age, or null for a free slot. */
  forEachSlot(
    nowMs: number,
    visit: (slot: number, gift: GiftSpec | null, ageS: number) => void,
  ): void;
  clear(): void;
  /** Gifts started so far. */
  readonly released: number;
}

export function createGiftPool(capacity: number): GiftPool {
  const gifts: (GiftSpec | null)[] = Array.from({ length: capacity }, () => null);
  const born = new Float64Array(capacity);
  let released = 0;
  /** Age of slot `i` in seconds, freeing it (and returning -1) when it has expired. */
  const ageOf = (i: number, nowMs: number): number => {
    const gift = gifts[i];
    if (!gift) return -1;
    const ageS = (nowMs - (born[i] ?? 0)) / 1000;
    if (ageS >= gift.lifetimeS || ageS < 0) {
      gifts[i] = null;
      return -1;
    }
    return ageS;
  };
  return {
    get released() {
      return released;
    },
    release(gift, nowMs) {
      for (let i = 0; i < capacity; i++) {
        if (ageOf(i, nowMs) >= 0) continue;
        gifts[i] = gift;
        born[i] = nowMs;
        released++;
        return;
      }
    },
    count(nowMs) {
      let living = 0;
      for (let i = 0; i < capacity; i++) if (ageOf(i, nowMs) >= 0) living++;
      return living;
    },
    forEachSlot(nowMs, visit) {
      for (let i = 0; i < capacity; i++) {
        const ageS = ageOf(i, nowMs);
        visit(i, ageS >= 0 ? (gifts[i] ?? null) : null, ageS);
      }
    },
    active(nowMs) {
      const living: ActiveGift[] = [];
      this.forEachSlot(nowMs, (slot, gift, ageS) => {
        if (gift) living.push({ slot, gift, ageS });
      });
      return living;
    },
    clear() {
      gifts.fill(null);
    },
  };
}
