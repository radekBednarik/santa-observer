// Life at home (specs/014 FR-008, research R7): chimney smoke, twinkling tree lights, elves on
// their rounds and gently idling reindeer. Decoration only, driven by real time (like the gallop,
// specs/003 animation.ts), never by the journey; held still under reduced motion or low quality.
import type { SantaHomeLayout } from './homeLayout.ts';

export const SMOKE_PUFFS = 6;
const SMOKE_PERIOD_S = 4.5;
const TAU = 2 * Math.PI;

export interface SmokePuff {
  /** Height up the smoke column, 0 (chimney top) → 1. */
  rise: number;
  scale: number;
  opacity: number;
}

const fract = (x: number) => x - Math.floor(x);

export function smokePuff(tS: number, i: number, still: boolean): SmokePuff {
  const rise = fract((still ? 0 : tS / SMOKE_PERIOD_S) + i / SMOKE_PUFFS);
  return {
    rise,
    scale: 0.6 + 1.2 * rise,
    // Fades in just above the chimney and out at the top.
    opacity: 0.55 * Math.min(1, rise * 6) * (1 - rise),
  };
}

/** Brightness of tree light `i`, 0.3..1. */
export function bulbGlow(tS: number, i: number, still: boolean): number {
  if (still) return 0.85;
  const wave = Math.sin(tS * (2.1 + (i % 5) * 0.37) + i * 1.9);
  return 0.65 + 0.35 * wave;
}

export interface ElfPose {
  position: [number, number, number];
  /** Facing along the loop. */
  yawRad: number;
}

const ELF_PERIOD_S = [7, 9.5, 8.2] as const;
const ELF_HOP = 0.02;

export function elfPose(tS: number, i: number, layout: SantaHomeLayout, still: boolean): ElfPose {
  const loop = layout.elfLoops[i];
  if (!loop) throw new RangeError(`elfPose: no elf ${String(i)}`);
  const period = ELF_PERIOD_S[i % ELF_PERIOD_S.length] as number;
  const angle = (still ? 0 : (TAU * tS) / period) + i * 2.1;
  // Alternate elves walk the other way round.
  const dir = i % 2 === 0 ? 1 : -1;
  const a = dir * angle;
  const hop = still ? 0 : ELF_HOP * Math.abs(Math.sin(angle * 6));
  return {
    position: [
      loop.centre[0] + loop.radius * Math.sin(a),
      loop.centre[1] + hop,
      loop.centre[2] + loop.radius * Math.cos(a),
    ],
    // Tangent of (sin a, cos a) is dir · (cos a, -sin a): facing yaw = atan2(x, z).
    yawRad: Math.atan2(dir * Math.cos(a), -dir * Math.sin(a)),
  };
}

export interface IdleSway {
  /** Small turn about +Y. */
  yawRad: number;
  /** Head nod about the head bone's X axis. */
  nodRad: number;
}

const STILL_SWAY: IdleSway = { yawRad: 0, nodRad: 0 };

export function idleSway(tS: number, i: number, still: boolean): IdleSway {
  if (still) return STILL_SWAY;
  const phase = i * 1.37;
  return {
    yawRad: 0.08 * Math.sin(tS * 0.45 + phase),
    nodRad: 0.12 * Math.max(0, Math.sin(tS * 0.8 + phase * 1.7)) ** 3,
  };
}
