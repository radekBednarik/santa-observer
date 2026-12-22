// A refreshment stand (specs/016 US1, research R6): a small festive wooden hut beside the flight
// path with a striped awning over the counter, a big steaming mug sign on the roof and a warm
// lantern. Santa's is run by an elf and sells eggnog; Ježíšek's is the same hut in white and gold,
// run by an angel, and sells hot cocoa. Built from three.js shapes in the same toy-like style as
// the home (homeModel.ts), static parts merged per colour.
//
// Model space is team space at the stand (layout.ts: +Z forward along the leg, +Y up, +X left, the
// team one unit long): the gift-bringer parks at the origin, which hovers ALTITUDE (0.15) above
// the ground in sleighLayer.ts, so the hut stands on y = STAND_GROUND_Y beside the path at +X.
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { SMOKE_PUFFS, smokePuff } from '../home/homeAnimation.ts';
import { mugPieces, type DrinkKind } from './helperModel.ts';
import { createKit, gable } from './homeModel.ts';
import { angelBeat } from './bendyWing.ts';
import { angelFigure, ANGEL_HEM_Y } from './jezisekModel.ts';

/** The named parts per stand kind, in the order they are added. */
export const STAND_PARTS = {
  santa: ['hut', 'awning', 'sign', 'steam', 'lantern', 'elf'],
  jezisek: ['hut', 'awning', 'sign', 'steam', 'lantern', 'angel'],
} as const satisfies Record<DrinkKind, readonly string[]>;

/** The ground under a parked team: its origin hovers 0.15 of its length up (sleighLayer.ts). */
export const STAND_GROUND_Y = -0.15;
/** Sideways (+X, the team's left) from the path to the middle of the hut. */
export const STAND_SIDE_OFFSET = 0.7;

/** Self-glow, as a fraction of each colour, so the stand reads on the dark night globe. */
const SELF_GLOW = 0.35;
/** The sign glows brighter while the stand is fresh, and goes almost dark once used. */
const SIGN_GLOW = { fresh: 0.6, used: 0.08 } as const;
/** A used stand's lantern is turned right down. */
const LANTERN_USED = 0.2;

const PALETTE = {
  santa: {
    walls: 0x9c5b34,
    trim: 0x7a4a2c,
    roof: 0xa3242f,
    stripeA: 0xd0152b,
    stripeB: 0xf8f8f8,
    counter: 0x6b3f22,
  },
  jezisek: {
    walls: 0xf6f1e6,
    trim: 0xe8b93c,
    roof: 0xe8b93c,
    stripeA: 0xf8f4ea,
    stripeB: 0xe8b93c,
    counter: 0xd8c9a8,
  },
} as const;

const COLOUR = {
  snow: 0xf4f8ff,
  post: 0x5a3a22,
  lantern: 0xffc46b,
  lanternFrame: 0x2a2a2a,
  steam: 0xf4f6fb,
  tunic: 0x2e8b3a,
  hat: 0xd0152b,
  skin: 0xf1c7a1,
} as const;

export interface BuiltStand {
  root: Group;
  parts: string[];
  /** A used stand (the gift-bringer has been): sign and lantern dimmed, no steam. */
  setUsed(used: boolean): void;
  /** Steam at real time `seconds`; nothing moves when `still` (reduced motion, low quality). */
  animate(seconds: number, still: boolean): void;
  dispose(): void;
}

// Hut proportions in team units: about as long as two sleighs, a little taller than Santa.
const WIDTH = 0.6; // along the path (Z)
const DEPTH = 0.34; // away from the path (X)
const WALL = 0.28;
const ROOF = 0.13;
const COUNTER = 0.13;
const SIGN_MUG = 0.14;
const STEAM_RISE = 0.16;

export function buildStand(kind: DrinkKind): BuiltStand {
  const kit = createKit(SELF_GLOW);
  // The sign and lantern get their own kit so dimming them never touches the hut's materials.
  const signKit = createKit(SIGN_GLOW.fresh);
  const colours = PALETTE[kind];
  const g = STAND_GROUND_Y;
  const cx = STAND_SIDE_OFFSET;
  const front = cx - DEPTH / 2; // the counter side, facing the path
  const t = 0.02;

  // The hut: back and side walls, a counter-high front, posts, a snowy gable roof.
  const hut = kit.part('hut');
  hut.add(new BoxGeometry(DEPTH + 0.06, 0.012, WIDTH + 0.06), colours.trim, cx, g + 0.006, 0);
  hut.add(new BoxGeometry(t, WALL, WIDTH), colours.walls, cx + DEPTH / 2 - t / 2, g + WALL / 2, 0);
  for (const side of [1, -1] as const) {
    hut.add(
      new BoxGeometry(DEPTH, WALL, t),
      colours.walls,
      cx,
      g + WALL / 2,
      side * (WIDTH / 2 - t / 2),
    );
    hut.add(
      new BoxGeometry(0.03, WALL, 0.03),
      colours.trim,
      front + 0.015,
      g + WALL / 2,
      side * (WIDTH / 2 - 0.015),
    );
  }
  hut.add(new BoxGeometry(t, COUNTER, WIDTH), colours.walls, front + t / 2, g + COUNTER / 2, 0);
  // The counter board, sticking out towards the path.
  hut.add(
    new BoxGeometry(0.07, 0.014, WIDTH - 0.04),
    colours.counter,
    front - 0.01,
    g + COUNTER + 0.007,
    0,
  );
  // Plank lines on the front.
  for (const y of [0.045, 0.09]) {
    hut.add(new BoxGeometry(0.004, 0.004, WIDTH - 0.02), colours.trim, front - 0.001, g + y, 0);
  }
  // The roof turned so its ridge runs along the path, a layer of snow on top.
  const roof = gable(DEPTH + 0.08, ROOF, WIDTH + 0.08);
  hut.add(roof, colours.roof, cx, g + WALL, 0);
  hut.add(gable(DEPTH + 0.04, ROOF + 0.008, WIDTH + 0.05), COLOUR.snow, cx, g + WALL + 0.01, 0);

  // The awning: red-and-white (white-and-gold) stripes sloping out over the counter.
  const awning = kit.part('awning');
  const stripes = 6;
  const reach = 0.13;
  const slope = 0.45;
  for (let i = 0; i < stripes; i++) {
    const z = -WIDTH / 2 + (WIDTH * (i + 0.5)) / stripes;
    const slat = new BoxGeometry(reach, 0.006, WIDTH / stripes + 0.001).rotateZ(slope);
    const colour = i % 2 === 0 ? colours.stripeA : colours.stripeB;
    awning.add(
      slat,
      colour,
      front - (reach / 2) * Math.cos(slope),
      g + WALL - 0.02 - (reach / 2) * Math.sin(slope),
      z,
    );
    // A scalloped valance under each stripe.
    const scallop = new SphereGeometry(
      WIDTH / stripes / 2,
      10,
      6,
      0,
      Math.PI * 2,
      Math.PI / 2,
      Math.PI / 2,
    );
    scallop.scale(0.2, 0.5, 1);
    awning.add(
      scallop,
      colour,
      front - reach * Math.cos(slope),
      g + WALL - 0.02 - reach * Math.sin(slope),
      z,
    );
  }
  const awningLow = g + WALL - 0.02 - reach * Math.sin(slope);
  const awningOut = front - reach * Math.cos(slope);

  // The sign: a post on the ridge and a big mug of the night's drink on top, handle along the path.
  const sign = signKit.part('sign');
  const ridge = g + WALL + ROOF;
  sign.add(new CylinderGeometry(0.008, 0.008, 0.05, 6), COLOUR.post, cx, ridge + 0.02, 0);
  const signBase = ridge + 0.04;
  for (const { geometry, colour } of mugPieces(kind, SIGN_MUG)) {
    // Turn the handle (+X) to face forwards (+Z), so it shows in profile from the path.
    sign.add(geometry, colour, cx, signBase, 0, -Math.PI / 2);
  }
  const steamFrom = signBase + SIGN_MUG + 0.01;

  // Steam: a few soft puffs, each with its own fading material.
  const steam = kit.part('steam');
  const puffGeometry = kit.keep(new SphereGeometry(0.022, 10, 8));
  const puffs = Array.from({ length: SMOKE_PUFFS }, () => {
    const material = kit.glowing(COLOUR.steam, 0.4);
    const puff = new Mesh(puffGeometry, material);
    steam.group.add(puff);
    return { puff, material };
  });

  // The lantern, hanging from the awning's front corner.
  const lanternPart = signKit.part('lantern');
  const lx = awningOut + 0.01;
  const lz = -WIDTH / 2 + 0.04;
  const ly = awningLow - 0.05;
  lanternPart.add(
    new CylinderGeometry(0.002, 0.002, 0.03, 4),
    COLOUR.lanternFrame,
    lx,
    ly + 0.035,
    lz,
  );
  lanternPart.add(new BoxGeometry(0.03, 0.006, 0.03), COLOUR.lanternFrame, lx, ly + 0.02, lz);
  lanternPart.add(new BoxGeometry(0.03, 0.006, 0.03), COLOUR.lanternFrame, lx, ly - 0.02, lz);
  const flameMaterial = signKit.glowing(COLOUR.lantern);
  const flame = new Mesh(signKit.keep(new SphereGeometry(0.016, 12, 8)), flameMaterial);
  flame.position.set(lx, ly, lz);
  lanternPart.group.add(flame);
  const flameColour = new Color(COLOUR.lantern);

  // Who runs the stand, standing at the counter's front corner, facing the path.
  let keeper: Group;
  if (kind === 'santa') {
    const elf = kit.part('elf');
    elf.add(new CylinderGeometry(0.006, 0.006, 0.014, 6), COLOUR.tunic, 0.006, 0.007, 0);
    elf.add(new CylinderGeometry(0.006, 0.006, 0.014, 6), COLOUR.tunic, -0.006, 0.007, 0);
    elf.add(new ConeGeometry(0.02, 0.04, 10), COLOUR.tunic, 0, 0.034, 0);
    elf.add(new SphereGeometry(0.012, 10, 8), COLOUR.skin, 0, 0.062, 0);
    const hat = new ConeGeometry(0.012, 0.03, 10);
    hat.rotateX(-0.35);
    elf.add(hat, COLOUR.hat, 0, 0.082, -0.004);
    keeper = elf.done();
    keeper.scale.setScalar(1.6);
    keeper.position.set(front - 0.07, g, WIDTH / 2 - 0.08);
  } else {
    const make = (geometry: BufferGeometry, colour: number) =>
      new Mesh(kit.keep(geometry), kit.material(colour));
    const figure = angelFigure(make, 'angel-figure');
    // Wings resting, a little open.
    for (const wing of figure.wings) wing.bend({ ...angelBeat(0, true), rest: 0.1 });
    keeper = new Group();
    keeper.name = 'angel';
    keeper.add(figure.group);
    const scale = 0.8;
    figure.group.scale.setScalar(scale);
    keeper.position.set(front - 0.07, g - ANGEL_HEM_Y * scale, WIDTH / 2 - 0.08);
  }
  keeper.rotation.y = -Math.PI / 2; // +Z turned to -X: facing the path

  const root = new Group();
  root.add(hut.done(), awning.done(), sign.done(), steam.done(), lanternPart.done(), keeper);
  root.traverse((o: Object3D) => {
    o.frustumCulled = false;
  });

  const signMaterials: MeshStandardMaterial[] = [];
  root.getObjectByName('sign')?.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial)
      signMaterials.push(o.material);
  });
  const lanternMaterials: MeshStandardMaterial[] = [];
  root.getObjectByName('lantern')?.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial)
      lanternMaterials.push(o.material);
  });

  let used = false;
  const setUsed = (value: boolean) => {
    used = value;
    const level = used ? SIGN_GLOW.used : SIGN_GLOW.fresh;
    for (const m of [...signMaterials, ...lanternMaterials])
      m.emissive.copy(m.color).multiplyScalar(level);
    flameMaterial.color.copy(flameColour).multiplyScalar(used ? LANTERN_USED : 1);
    steam.group.visible = !used;
  };

  const animate = (seconds: number, still: boolean) => {
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const entry = puffs[i];
      if (!entry) continue;
      const { rise, scale, opacity } = smokePuff(seconds, i, still);
      // A gentle drift along the path as it rises, as if in a breeze.
      entry.puff.position.set(cx, steamFrom + rise * STEAM_RISE, rise * 0.03);
      entry.puff.scale.setScalar(scale);
      entry.material.opacity = opacity;
    }
  };
  setUsed(false);
  animate(0, true);

  return {
    root,
    parts: [...STAND_PARTS[kind]],
    setUsed,
    animate,
    dispose() {
      kit.dispose();
      signKit.dispose();
    },
  };
}
