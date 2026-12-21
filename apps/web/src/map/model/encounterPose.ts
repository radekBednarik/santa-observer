// Where the encounter figures are (specs/024 research R3): pure and free of three.js, so it is
// unit-tested without WebGL; encounterScene.ts turns these numbers into transforms.
//
// Offsets are in team space (layout.ts: +Z forward, +Y up, +X left, the team one unit long and
// centred on the gift-bringer's position), like the air-drop helper (refreshmentPose.ts).
import type { CurrentEncounter, EncounterKind } from '@santa/core';
import type { Triple } from './layout.ts';

export interface FigurePose {
  offset: Triple;
  /** Turn about +Y, radians (0 = facing the team's direction of travel). */
  yawRad: number;
  /** Roll about the figure's forward axis, radians. */
  bankRad: number;
}

export interface EncounterPose {
  kind: EncounterKind;
  /** False once the visitors have gone (the end of 'leave'). */
  visible: boolean;
  /** One pose per figure of the kind (FIGURE_COUNT). */
  figures: FigurePose[];
  /**
   * The kind's own effect, 0..1: the UFO's beam, the portal's size, the caught balloon's way to
   * the hands, the space station's greeting light. 0 for the others.
   */
  effect: number;
  /** See-through visitors (the parallel world): 0 invisible .. 1 as see-through as they get. */
  fade: number;
}

/** How many figures each kind poses. */
export const FIGURE_COUNT: Readonly<Record<EncounterKind, number>> = Object.freeze({
  jets: 3,
  ufo: 1,
  parallel: 2,
  stork: 1,
  station: 1,
  geese: 7,
  balloons: 5,
});

const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const add = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: Triple, b: Triple, t: number): Triple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

interface Choreography {
  /** Where each figure holds during the act, at act progress p (0..1). */
  slot(i: number, p: number): Triple;
  /** Offset from the act start slot it comes from. */
  from(i: number): Triple;
  /** Offset from the act end slot it leaves to. */
  to(i: number): Triple;
  bankIn: number;
  bankOut: number;
}

const side = (i: number) => (i % 2 === 0 ? 1 : -1);

const JETS: Triple[] = [
  [1.1, 0.1, 0.2],
  [-1.1, 0.1, 0.2],
  [0, 0.65, -0.9],
];
// Beside the team on its right, level with the leaders: a V ahead would sit under the panel
// on many screens.
const geeseSlot = (i: number): Triple => {
  const k = Math.ceil(i / 2);
  return [-0.95 + (i === 0 ? 0 : side(i) * 0.28 * k), 0.4, 0.7 - 0.26 * k];
};
const balloonSlot = (i: number, p: number): Triple => [
  -0.9 + 0.12 * Math.sin(i * 2.1),
  0.5 + 0.1 * i,
  0.8 - 0.6 * p + 0.1 * Math.cos(i * 1.7),
];
// Low beside the team: height goes up the tilted screen, towards the info panel.
const PORTAL: Triple = [0.85, 0.25, 0.7];
const VISITOR: Triple = [0.85, 0.1, 0];

const CHOREOGRAPHY: Readonly<Record<EncounterKind, Choreography>> = {
  jets: {
    slot: (i) => JETS[i] ?? JETS[0] ?? [0, 0, 0],
    from: (i) => [(i === 2 ? 0 : side(i)) * 1.5, 1, -5],
    to: (i) => [(i === 2 ? 0 : side(i)) * 3, 2.5, 4],
    bankIn: 0.5,
    bankOut: -0.7,
  },
  ufo: {
    slot: (_i, p) => [-1.2, 1.2 + 0.1 * Math.sin(p * Math.PI * 4), 0.3],
    from: () => [-2, 3, 1],
    to: () => [0, 7, 2],
    bankIn: 0.3,
    bankOut: 0,
  },
  parallel: {
    // Figure 0 is the portal (it stays put), figure 1 the visitor.
    slot: (i) => (i === 0 ? PORTAL : VISITOR),
    from: (i) => (i === 0 ? [0, 0, 0] : [PORTAL[0] - VISITOR[0], PORTAL[1] - VISITOR[1], 0.75]),
    to: (i) => (i === 0 ? [0, 0, 0] : [PORTAL[0] - VISITOR[0], PORTAL[1] - VISITOR[1], 0.75]),
    bankIn: 0,
    bankOut: 0,
  },
  stork: {
    slot: (_i, p) => [-1.0, 0.25 + 0.05 * Math.sin(p * Math.PI * 6), 0.1],
    from: () => [-3, 0.8, -3],
    to: () => [-3, 1.2, 4],
    bankIn: -0.3,
    bankOut: 0.4,
  },
  station: {
    // Above the team (drawn smaller, so it reads as far away), crossing slowly from one side of
    // the sky to the other. Height goes up the tilted screen, where the info panel sits: stay low.
    slot: (_i, p) => [1.2 - 2.4 * p, 0.75, 0.2 - 0.8 * p],
    from: () => [3, 0, -3],
    to: () => [-3, 0, 3],
    bankIn: 0,
    bankOut: 0,
  },
  geese: {
    slot: (i, p) => {
      const s = geeseSlot(i);
      return [s[0], s[1] + 0.03 * Math.sin(p * Math.PI * 8 + i), s[2]];
    },
    from: () => [3, 1, 3],
    to: () => [-3, 1.5, 5],
    bankIn: -0.4,
    bankOut: 0.4,
  },
  balloons: {
    slot: (i, p) => balloonSlot(i, p),
    from: () => [0, 0.3, 4.5],
    to: () => [0, 0.8, -5],
    bankIn: 0,
    bankOut: 0,
  },
};

/** How strongly the kind's own effect shows in the act, with a short fade at both ends. */
const actEffect = (p: number) => Math.min(1, p * 6, (1 - p) * 6);

/**
 * The figures' poses; null outside encounters. Continuous across phase boundaries. With `still`
 * (reduced motion) the act pose is held for the whole encounter.
 */
export function encounterPose(
  current: CurrentEncounter | null,
  options: { still: boolean; hands: Triple },
): EncounterPose | null {
  if (!current) return null;
  const { kind } = current;
  const c = CHOREOGRAPHY[kind];
  const phase = options.still ? 'act' : current.phase;
  const p = options.still ? 0.5 : clamp01(current.phaseProgress);
  const figures: FigurePose[] = [];
  for (let i = 0; i < FIGURE_COUNT[kind]; i++) {
    let offset: Triple;
    let bankRad = 0;
    if (phase === 'arrive') {
      const start = c.slot(i, 0);
      offset = mix(add(start, c.from(i)), start, smoothstep(p));
      bankRad = c.bankIn * Math.sin(Math.PI * p) * (kind === 'jets' && i === 1 ? -1 : 1);
    } else if (phase === 'act') {
      offset = c.slot(i, p);
    } else {
      const end = c.slot(i, 1);
      offset = mix(end, add(end, c.to(i)), p * p);
      bankRad = c.bankOut * Math.sin(Math.PI * p) * (kind === 'jets' && i === 1 ? -1 : 1);
    }
    figures.push({ offset, yawRad: 0, bankRad });
  }

  let effect = 0;
  let fade = 1;
  if (kind === 'ufo' || kind === 'station') effect = phase === 'act' ? actEffect(p) : 0;
  if (kind === 'parallel') {
    // The portal opens in the first half of the arrival and closes in the second half of the
    // leaving; the visitor fades in and out with it.
    if (phase === 'arrive') effect = smoothstep(p * 2);
    else if (phase === 'act') effect = 1;
    else effect = 1 - smoothstep(p * 2 - 1);
    fade =
      phase === 'arrive' ? smoothstep(p * 2 - 0.5) : phase === 'leave' ? 1 - smoothstep(p * 2) : 1;
  }
  if (kind === 'balloons') {
    // One balloon goes to the gift-bringer's hands in the first half of the act and stays.
    effect = phase === 'arrive' ? 0 : phase === 'act' ? smoothstep(p * 2) : 1;
    const held = figures[0];
    if (held) {
      const ready = phase === 'leave' ? c.slot(0, 1) : held.offset;
      const hold: Triple = [options.hands[0], options.hands[1] + 0.35, options.hands[2]];
      held.offset = mix(ready, hold, effect);
    }
  }
  return {
    kind,
    visible: !(current.phase === 'leave' && current.phaseProgress >= 1),
    figures,
    effect,
    fade,
  };
}
