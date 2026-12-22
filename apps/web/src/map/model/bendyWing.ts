// Wings that beat like wings (specs/025 research R7): a flat wing, authored along +X from the
// shoulder, is bent along its span. The slope of the wing at each point is a sine that reaches the
// tip later than the shoulder, so the beat rolls outwards, with a fold on the upstroke. The bend is
// in the XY plane, so it suits a bird's wing lying in XZ and an angel's wing standing in XY alike.
import { BufferAttribute, DynamicDrawUsage, Group, type BufferGeometry, type Mesh } from 'three';

export interface WingBeat {
  /** Where in the beat the shoulder is, radians. */
  phase: number;
  /** 0 = held still (gliding, resting) .. 1 = beating fully. */
  strength: number;
  /** Largest slope at the tip, radians. */
  amplitude: number;
  /** How far the tip is behind the shoulder, radians of phase. */
  lag: number;
  /** How far the outer wing folds down on the upstroke, radians. */
  fold: number;
  /** Slope of the whole wing when held, radians. */
  rest: number;
}

/** The shoulder's share of the tip's amplitude. */
const SHOULDER = 0.55;

const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Slope of the wing at span fraction `s` (0 shoulder, 1 tip), radians, up is positive. */
export function wingSlope(beat: WingBeat, s: number): number {
  const phase = beat.phase - beat.lag * s;
  const swing = beat.amplitude * (SHOULDER + (1 - SHOULDER) * s) * Math.sin(phase);
  const fold = beat.fold * smoothstep((s - 0.3) / 0.5) * Math.max(0, Math.cos(phase));
  return beat.rest + beat.strength * (swing - fold);
}

const STORK = { hz: 1.1, beatS: 4.5, glideS: 3, easeS: 0.8 } as const;
const GOOSE_HZ = 1.45;

/** A stork: slow deep beats, then a glide on spread wings (FR-017). */
export function storkBeat(seconds: number, still: boolean): WingBeat {
  const t = seconds % (STORK.beatS + STORK.glideS);
  const beating = smoothstep(t / STORK.easeS) * smoothstep((STORK.beatS - t) / STORK.easeS);
  return {
    phase: still ? 0 : 2 * Math.PI * STORK.hz * seconds,
    strength: still ? 0 : beating,
    amplitude: 0.75,
    lag: 1.5,
    fold: 0.55,
    rest: 0.1,
  };
}

/** A goose of the V: steady beats, each bird a little later than the one ahead (FR-017). */
export function gooseBeat(seconds: number, index: number, still: boolean): WingBeat {
  return {
    phase: still ? 0 : 2 * Math.PI * GOOSE_HZ * seconds - index * 0.9,
    strength: still ? 0 : 1,
    amplitude: 0.7,
    lag: 1.6,
    fold: 0.5,
    rest: 0.08,
  };
}

/** An angel: calm, shallow ripples (FR-018). */
export function angelBeat(
  seconds: number,
  still: boolean,
  { hz, amplitude }: { hz: number; amplitude: number } = { hz: 1.6, amplitude: 0.44 },
): WingBeat {
  return {
    phase: still ? 0 : 2 * Math.PI * hz * seconds,
    strength: still ? 0 : 1,
    amplitude,
    lag: 1.3,
    fold: 0.2,
    rest: 0,
  };
}

export interface BendyWing {
  /** Hang it at the shoulder. */
  group: Group;
  bend(beat: WingBeat): void;
}

/** Samples of the bent centre line; feathers may reach a little past the arm's tip. */
const SAMPLES = 24;
const REACH = 1.5;

/**
 * A wing of flat parts, each authored along +X with the shoulder at the origin; `side` -1 mirrors
 * it to the right. `curve` is the held wing's own shape: extra slope along the span. `make` turns a
 * geometry into a mesh whose geometry and material the caller frees.
 */
export function bendyWing(options: {
  parts: readonly { geometry: BufferGeometry; colour: number }[];
  span: number;
  side: 1 | -1;
  curve?: (s: number) => number;
  make: (geometry: BufferGeometry, colour: number) => Mesh;
}): BendyWing {
  const { span, side } = options;
  const curve = options.curve ?? (() => 0);
  const group = new Group();
  const step = (REACH * span) / SAMPLES;
  const parts = options.parts.map(({ geometry, colour }) => {
    const position = geometry.getAttribute('position') as BufferAttribute;
    const normal = geometry.getAttribute('normal') as BufferAttribute;
    const flat = { position: position.array.slice(), normal: normal.array.slice() };
    position.setUsage(DynamicDrawUsage);
    normal.setUsage(DynamicDrawUsage);
    const index = geometry.getIndex();
    if (side < 0 && index) {
      // Mirroring turns the faces inside out: swap two corners of each triangle.
      for (let i = 0; i < index.count; i += 3) {
        const second = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, second);
      }
    }
    group.add(options.make(geometry, colour));
    return { position, normal, flat };
  });
  // The centre line and its slope at each sample.
  const xs = new Float32Array(SAMPLES + 1);
  const ys = new Float32Array(SAMPLES + 1);
  const slopes = new Float32Array(SAMPLES + 1);

  let at = 0;
  let next = 0;
  let t = 0;
  const lerp = (a: Float32Array) => (a[at] ?? 0) + ((a[next] ?? 0) - (a[at] ?? 0)) * t;
  let last: WingBeat | null = null;
  const same = (a: WingBeat, b: WingBeat) =>
    a.strength === b.strength &&
    a.rest === b.rest &&
    // Without strength, only the rest slope shows.
    (a.strength === 0 ||
      (a.phase === b.phase && a.amplitude === b.amplitude && a.lag === b.lag && a.fold === b.fold));

  const bend = (beat: WingBeat) => {
    // Resting wings cost nothing: Ježíšek's angels ask every frame.
    if (last && same(last, beat)) return;
    last = beat;
    const slopeAt = (i: number) => {
      const s = Math.min(1, (i * step) / span);
      return curve(s) + wingSlope(beat, s);
    };
    slopes[0] = slopeAt(0);
    for (let i = 1; i <= SAMPLES; i++) {
      const slope = slopeAt(i);
      const middle = (slope + (slopes[i - 1] ?? 0)) / 2;
      slopes[i] = slope;
      xs[i] = (xs[i - 1] ?? 0) + Math.cos(middle) * step;
      ys[i] = (ys[i - 1] ?? 0) + Math.sin(middle) * step;
    }
    for (const { position, normal, flat } of parts) {
      for (let v = 0; v < position.count; v++) {
        const along = Math.min(SAMPLES - 1e-3, Math.max(0, (flat.position[v * 3] ?? 0) / step));
        at = Math.floor(along);
        next = at + 1;
        t = along - at;
        const slope = lerp(slopes);
        const sin = Math.sin(slope);
        const cos = Math.cos(slope);
        const y = flat.position[v * 3 + 1] ?? 0;
        position.setXYZ(
          v,
          side * (lerp(xs) - sin * y),
          lerp(ys) + cos * y,
          flat.position[v * 3 + 2] ?? 0,
        );
        const nx = flat.normal[v * 3] ?? 0;
        const ny = flat.normal[v * 3 + 1] ?? 0;
        normal.setXYZ(
          v,
          side * (cos * nx - sin * ny),
          sin * nx + cos * ny,
          flat.normal[v * 3 + 2] ?? 0,
        );
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }
  };
  return { group, bend };
}
