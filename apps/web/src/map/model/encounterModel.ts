// The funny encounters' figures (specs/024 research R3): toy-like three.js shapes in the style of
// the elf biplane (helperModel.ts), built on first use, no downloads. Model space is team space
// (layout.ts: +Z forward, +Y up, +X left, the team one unit long). Each built kind holds one
// Object3D per figure (encounterPose.ts FIGURE_COUNT), posed by encounterScene.ts.
import {
  AnimationMixer,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  type Material,
  type Object3D,
} from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Bringer, EncounterKind } from '@santa/core';
import { createKit } from './homeModel.ts';
import { buildJezisek } from './jezisekModel.ts';
import { buildSleigh } from './sleighModel.ts';
import { teamLayout } from './layout.ts';
import { angelBeat, bendyWing, gooseBeat, storkBeat, type BendyWing } from './bendyWing.ts';
import { FIGURE_COUNT, type EncounterPose } from './encounterPose.ts';
import type { Herd } from './encounterScene.ts';
import { createSmokeTrail, type SmokeTrail } from './smokeTrail.ts';

/** Gallop phase offset between rows, seconds, as in the watched team (sleighLayer.ts). */
const ROW_PHASE_S = 0.17;

/** Self-glow, as a fraction of each colour, so the figures read on the dark night globe. */
const SELF_GLOW = 0.6;

const COLOUR = {
  jetGrey: 0x9aa4ae,
  jetDark: 0x5c6670,
  canopy: 0x7fc8ff,
  trailRed: 0xff3b3b,
  trailGreen: 0x3bff6a,
  saucer: 0xc9d1d9,
  dome: 0x8affc1,
  beam: 0xd8ff8a,
  portal: 0xb06cff,
  portalInner: 0x6a2cff,
  white: 0xf6f6f2,
  black: 0x202020,
  beak: 0xf08a24,
  bundle: 0xf7c6d9,
  solar: 0x2a4fa8,
  module: 0xe8e8e8,
  blink: 0xff3030,
  goose: 0x8a7f72,
  gooseDark: 0x2b2b2b,
  // Flight feathers: lighter than life, or they vanish against the night globe.
  storkFlight: 0x59616e,
  gooseFlight: 0x5d5146,
  string: 0xdddddd,
} as const;

const BALLOON_COLOURS = [0xe8303a, 0x2f8be8, 0xf2c230, 0x38b84a, 0xc04ad8] as const;

export interface BuiltEncounter {
  kind: EncounterKind;
  root: Group;
  /** One per figure, in pose order. */
  figures: Object3D[];
  /** Per-frame motion (wings, spin, blink) and the kind's effect (0..1) and fade (0..1). */
  animate(seconds: number, still: boolean, effect: number, fade: number): void;
  /** Smoke left behind by the figures, from their poses at earlier moments (specs/025). */
  trail?(poseAt: (elapsedS: number) => EncounterPose, elapsedS: number): void;
  dispose(): void;
}

function noCulling(root: Object3D): void {
  root.traverse((o) => {
    o.frustumCulled = false;
  });
}

/** Where the smoke leaves a jet's left wing. */
const WINGTIP = { x: 0.2, y: -0.005, z: -0.17 } as const;

/** Three plain grey jets, no markings (FR-017), with red and green smoke trails. */
function buildJets(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-jets';
  const figures: Object3D[] = [];
  // Smoke from the wingtips: red on the left (+X), green on the right. In team space, not on the
  // jet: the smoke stays where the jet has been.
  const trails: { jet: number; x: number; smoke: SmokeTrail }[] = [];
  for (let i = 0; i < FIGURE_COUNT.jets; i++) {
    const jet = kit.part('jet');
    jet.add(new CylinderGeometry(0.03, 0.04, 0.46, 12).rotateX(Math.PI / 2), COLOUR.jetGrey);
    jet.add(new ConeGeometry(0.03, 0.12, 12).rotateX(Math.PI / 2), COLOUR.jetGrey, 0, 0, 0.29);
    jet.add(new SphereGeometry(0.03, 10, 6).scale(1, 0.8, 2), COLOUR.canopy, 0, 0.03, 0.1);
    // Delta wing: a flat three-sided cone, point forward.
    const wing = new ConeGeometry(0.24, 0.34, 3).rotateX(Math.PI / 2).scale(1, 0.06, 1);
    jet.add(wing, COLOUR.jetDark, 0, -0.005, -0.04);
    jet.add(new BoxGeometry(0.008, 0.1, 0.1), COLOUR.jetDark, 0, 0.06, -0.18);
    const group = jet.done();
    root.add(group);
    figures.push(group);
    for (const [x, colour, name] of [
      [WINGTIP.x, COLOUR.trailRed, 'trail-red'],
      [-WINGTIP.x, COLOUR.trailGreen, 'trail-green'],
    ] as const) {
      const smoke = createSmokeTrail((geometry) => {
        const material = kit.glowing(colour, 0.9, true);
        material.blending = NormalBlending;
        material.vertexColors = true;
        return new Mesh(kit.keep(geometry), material);
      });
      smoke.mesh.name = name;
      trails.push({ jet: i, x, smoke });
      root.add(smoke.mesh);
    }
  }
  noCulling(root);
  return {
    kind: 'jets',
    root,
    figures,
    animate: () => {},
    trail(poseAt, elapsedS) {
      // Every trail samples the same moments: pose the flight once for each.
      const past = new Map<number, EncounterPose>();
      const posed = (age: number) => {
        let found = past.get(age);
        if (!found) past.set(age, (found = poseAt(elapsedS - age)));
        return found;
      };
      for (const { jet, x, smoke } of trails) {
        smoke.update((age) => {
          const figure = posed(age).figures[jet];
          if (!figure) return [0, 0, 0];
          const { offset, bankRad } = figure;
          const [sin, cos] = [Math.sin(bankRad), Math.cos(bankRad)];
          return [
            offset[0] + x * cos - WINGTIP.y * sin,
            offset[1] + x * sin + WINGTIP.y * cos,
            offset[2] + WINGTIP.z,
          ];
        }, elapsedS);
      }
    },
    dispose: kit.dispose,
  };
}

/** A silver saucer with a glowing dome, a ring of lights and a beam towards the sleigh. */
function buildUfo(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-ufo';
  const ufo = new Group();
  ufo.name = 'ufo';
  const body = kit.part('saucer');
  body.add(new SphereGeometry(0.3, 24, 12).scale(1, 0.22, 1), COLOUR.saucer);
  body.add(new TorusGeometry(0.3, 0.015, 6, 32).rotateX(Math.PI / 2), COLOUR.jetDark);
  const spinner = body.done();
  const dome = new Mesh(
    kit.keep(new SphereGeometry(0.12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    kit.glowing(COLOUR.dome, 0.85),
  );
  dome.name = 'dome';
  dome.position.y = 0.04;
  spinner.add(dome);
  const lights = new Group();
  lights.name = 'lights';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const light = new Mesh(
      kit.keep(new SphereGeometry(0.02, 6, 4)),
      kit.glowing(BALLOON_COLOURS[i % BALLOON_COLOURS.length] ?? COLOUR.dome),
    );
    light.position.set(Math.cos(a) * 0.3, -0.01, Math.sin(a) * 0.3);
    lights.add(light);
  }
  spinner.add(lights);
  ufo.add(spinner);
  // The beam: a cone from the saucer's belly down towards the sleigh (to its right and below).
  const beamMaterial = kit.glowing(COLOUR.beam, 0.35, true);
  const beam = new Mesh(
    kit.keep(new ConeGeometry(0.32, 1.7, 20, 1, true).translate(0, -0.85, 0)),
    beamMaterial,
  );
  beam.name = 'beam';
  beam.rotation.z = Math.PI / 4;
  ufo.add(beam);
  root.add(ufo);
  noCulling(root);
  return {
    kind: 'ufo',
    root,
    figures: [ufo],
    animate(seconds, still, effect) {
      if (!still) spinner.rotation.y = seconds * 2.5;
      beam.visible = effect > 0;
      beamMaterial.opacity = 0.35 * effect;
    },
    dispose: kit.dispose,
  };
}

/** See-through copies of a model: every mesh gets its own transparent, unlit, bluish material. */
function ghostly(root: Object3D): { setFade(fade: number): void; dispose(): void } {
  const materials: { material: MeshBasicMaterial; base: number }[] = [];
  const tint = new Color(0xd8e8ff);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const source = o.material as Material | Material[];
    const one = Array.isArray(source) ? source[0] : source;
    const colour =
      one instanceof MeshStandardMaterial || one instanceof MeshBasicMaterial
        ? one.color.clone()
        : new Color(0xffffff);
    // Unlit, so the visitor reads on the night side too; glows keep their own faintness.
    const base = 0.85 * (one?.transparent ? one.opacity : 1);
    const ghost = new MeshBasicMaterial({
      color: colour.lerp(tint, 0.55),
      transparent: true,
      opacity: base,
      depthWrite: false,
      toneMapped: false,
      blending: one?.blending ?? NormalBlending,
    });
    o.material = ghost;
    materials.push({ material: ghost, base });
  });
  return {
    setFade(fade) {
      for (const { material, base } of materials) material.opacity = base * fade;
    },
    dispose: () => {
      for (const { material } of materials) material.dispose();
    },
  };
}

/** Nine reindeer in harness, cloned from the loaded one: shared geometry, own skeletons. */
function buildHerd({ source, gallop }: Herd) {
  const root = new Group();
  root.name = 'reindeer';
  const mixers: AnimationMixer[] = [];
  for (const { position, scale, yawRad } of teamLayout().reindeer) {
    const deer = cloneSkinned(source);
    deer.position.set(...position);
    deer.scale.setScalar(scale);
    deer.rotation.set(0, yawRad, 0);
    root.add(deer);
    if (!gallop) continue;
    const mixer = new AnimationMixer(deer);
    mixer.clipAction(gallop).play();
    mixers.push(mixer);
  }
  return {
    root,
    gallop(seconds: number) {
      // Pairs in step, rows one after the other, like the watched team.
      mixers.forEach((mixer, i) => mixer.setTime(seconds + Math.ceil(i / 2) * ROW_PHASE_S));
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof SkinnedMesh) o.skeleton.dispose();
      });
    },
  };
}

/** A shimmering portal and the other gift-bringer from a parallel world, see-through. */
function buildParallel(watched: Bringer, herd: Herd | null): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-parallel';
  const portal = new Group();
  portal.name = 'portal';
  const ring = new Mesh(kit.keep(new TorusGeometry(0.4, 0.04, 10, 40)), kit.glowing(COLOUR.portal));
  const innerMaterial = kit.glowing(COLOUR.portalInner, 0.45, true);
  const inner = new Mesh(kit.keep(new CircleGeometry(0.38, 40)), innerMaterial);
  // Seen from either way along the flight.
  innerMaterial.side = DoubleSide;
  portal.add(ring, inner);

  const visitor = new Group();
  visitor.name = 'visitor';
  let freeVisitor: () => void;
  let body: Object3D;
  let wings: BendyWing[] = [];
  let reindeer: ReturnType<typeof buildHerd> | undefined;
  if (watched === 'santa') {
    const jezisek = buildJezisek();
    body = jezisek.root;
    wings = jezisek.wings;
    freeVisitor = () => {
      jezisek.dispose();
    };
  } else {
    const sleigh = buildSleigh(teamLayout());
    body = sleigh.root;
    freeVisitor = () => {
      sleigh.dispose();
    };
  }
  // The visitor's own materials are swapped for ghostly ones; free the originals now.
  const originals = new Set<Material>();
  body.traverse((o) => {
    if (o instanceof Mesh) originals.add(o.material as Material);
  });
  if (watched === 'jezisek' && herd) {
    // The whole team (specs/025 FR-010); its lent materials stay the layer's.
    reindeer = buildHerd(herd);
    body.add(reindeer.root);
  }
  const ghost = ghostly(body);
  for (const m of originals) m.dispose();
  // Its size is the pose's (encounterPose.ts visitorScale).
  visitor.add(body);
  root.add(portal, visitor);
  noCulling(root);
  return {
    kind: 'parallel',
    root,
    figures: [portal, visitor],
    animate(seconds, still, effect, fade) {
      portal.visible = effect > 0.01;
      if (!still) ring.rotation.z = seconds * 1.5;
      innerMaterial.opacity = 0.25 + (still ? 0.1 : 0.15 * Math.sin(seconds * 6));
      visitor.visible = fade > 0.01;
      ghost.setFade(fade);
      if (!visitor.visible) return;
      const beat = angelBeat(seconds, still);
      for (const wing of wings) wing.bend(beat);
      reindeer?.gallop(still ? 0 : seconds);
    },
    dispose() {
      ghost.dispose();
      reindeer?.dispose();
      freeVisitor();
      kit.dispose();
    },
  };
}

/** A thin sheet along the span between two edges (z by span fraction), slightly arched. */
function sheet(
  span: number,
  [from, to, steps]: readonly [number, number, number],
  lead: (s: number) => number,
  trail: (s: number) => number,
  lift = 0,
): BufferGeometry {
  const ACROSS = 3;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = from + ((to - from) * i) / steps;
    const [z0, z1] = [lead(s), trail(s)];
    for (let j = 0; j <= ACROSS; j++) {
      const c = j / ACROSS;
      position.push(
        s * span,
        lift + 0.12 * Math.abs(z0 - z1) * Math.sin(Math.PI * c),
        z0 + (z1 - z0) * c,
      );
      normal.push(0, 1, 0);
      if (i === steps || j === ACROSS) continue;
      const v = i * (ACROSS + 1) + j;
      index.push(v, v + ACROSS + 1, v + 1, v + 1, v + ACROSS + 1, v + ACROSS + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Where the hand of a bird's wing ends and the separate fingers of the tip begin. */
const HAND = 0.72;

/**
 * A bird's pair of wings (specs/025 FR-016), lying in XZ: covert feathers in one colour in front,
 * flight feathers with a scalloped edge behind, and spread fingers at the tip.
 */
function birdWings(
  kit: ReturnType<typeof createKit>,
  bird: { span: number; chord: number; covert: number; flight: number; fingers: number },
): { group: Group; wings: BendyWing[] } {
  const { span, chord } = bird;
  // The leading edge runs forward to the wrist, then sweeps back.
  const lead = (s: number) =>
    chord * (0.4 + 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.1)) - 0.3 * s * s);
  const middle = (s: number) => lead(s) - chord * 0.52 * (1 - 0.35 * s);
  const trail = (s: number) =>
    lead(s) - chord * (1 - 0.3 * s) + chord * 0.07 * Math.abs(Math.sin(Math.PI * 9 * s));
  const make = (geometry: BufferGeometry, colour: number) => {
    const material = kit.material(colour);
    material.side = DoubleSide;
    return new Mesh(kit.keep(geometry), material);
  };
  const group = new Group();
  group.name = 'wings';
  const wings = ([1, -1] as const).map((side) => {
    const flight = [sheet(span, [0, HAND, 27], middle, trail)];
    for (let i = 0; i < bird.fingers; i++) {
      const t = bird.fingers === 1 ? 0 : i / (bird.fingers - 1);
      const root = lead(HAND) - 0.006 - (lead(HAND) - trail(HAND) - 0.012) * t;
      const end = 1 - 0.16 * Math.abs(t - 0.25);
      const at = (s: number) => Math.max(0, (s - HAND + 0.06) / (end - HAND + 0.06));
      const line = (s: number) => root - chord * (0.12 + 0.75 * t) * at(s) ** 1.4;
      const half = (s: number) => chord * 0.075 * Math.sqrt(Math.max(0, 1 - at(s) ** 3));
      flight.push(
        sheet(
          span,
          [HAND - 0.06, end, 7],
          (s) => line(s) + half(s),
          (s) => line(s) - half(s),
          // The front fingers bend up a little more, as on a soaring bird.
          0.004 * (1 - t),
        ),
      );
    }
    const merged = mergeGeometries(flight);
    for (const part of flight) part.dispose();
    const wing = bendyWing({
      parts: [
        { geometry: sheet(span, [0, HAND + 0.04, 16], lead, middle, 0.001), colour: bird.covert },
        { geometry: merged, colour: bird.flight },
      ],
      span,
      side,
      // Rising from the shoulder and level at the wrist.
      curve: (s) => 0.22 - 0.3 * s,
      make,
    });
    group.add(wing.group);
    return wing;
  });
  return { group, wings };
}

/** A white stork with black wingtips carrying a baby bundle in its beak. */
function buildStork(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-stork';
  const stork = new Group();
  stork.name = 'stork';
  const body = kit.part('stork-body');
  body.add(new SphereGeometry(0.07, 12, 8).scale(1, 0.85, 1.9), COLOUR.white);
  body.add(
    new CylinderGeometry(0.015, 0.02, 0.16, 8).rotateX(Math.PI / 3),
    COLOUR.white,
    0,
    0.05,
    0.15,
  );
  body.add(new SphereGeometry(0.03, 10, 8), COLOUR.white, 0, 0.09, 0.22);
  body.add(new ConeGeometry(0.012, 0.13, 8).rotateX(Math.PI / 2), COLOUR.beak, 0, 0.085, 0.31);
  // Legs trailing behind.
  for (const x of [0.02, -0.02]) {
    body.add(
      new CylinderGeometry(0.005, 0.005, 0.2, 5).rotateX(Math.PI / 2),
      COLOUR.beak,
      x,
      -0.02,
      -0.2,
    );
  }
  body.add(new ConeGeometry(0.05, 0.1, 6).rotateX(-Math.PI / 2), COLOUR.black, 0, 0.01, -0.15);
  stork.add(body.done());
  const { group: pair, wings } = birdWings(kit, {
    span: 0.42,
    chord: 0.15,
    covert: COLOUR.white,
    flight: COLOUR.storkFlight,
    fingers: 6,
  });
  pair.position.y = 0.035;
  stork.add(pair);
  const bundle = kit.part('bundle');
  bundle.add(new CylinderGeometry(0.002, 0.002, 0.06, 4), COLOUR.string, 0, 0.05, 0.36);
  bundle.add(new SphereGeometry(0.04, 10, 8).scale(1, 0.8, 1.2), COLOUR.bundle, 0, 0.0, 0.36);
  bundle.add(new SphereGeometry(0.018, 8, 6), 0xf1c7a1, 0, 0.02, 0.4);
  stork.add(bundle.done());
  root.add(stork);
  noCulling(root);
  return {
    kind: 'stork',
    root,
    figures: [stork],
    animate(seconds, still) {
      const beat = storkBeat(seconds, still);
      for (const wing of wings) wing.bend(beat);
    },
    dispose: kit.dispose,
  };
}

/** A space station: a truss, four blue solar wings, white modules and a blinking greeting light. */
function buildStation(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-station';
  const station = kit.part('station');
  station.add(new BoxGeometry(1.3, 0.04, 0.04), COLOUR.module);
  station.add(new CylinderGeometry(0.06, 0.06, 0.4, 12).rotateX(Math.PI / 2), COLOUR.module);
  station.add(new CylinderGeometry(0.05, 0.05, 0.25, 12), COLOUR.module, 0, 0, 0.15);
  for (const x of [-0.55, -0.3, 0.3, 0.55]) {
    station.add(new BoxGeometry(0.2, 0.01, 0.4), COLOUR.solar, x, 0, 0);
  }
  const group = station.done();
  group.name = 'station';
  // Smaller than its neighbours: it is meant to look far above them.
  group.scale.setScalar(0.6);
  const blinkMaterial = kit.glowing(COLOUR.blink, 1);
  const blink = new Mesh(kit.keep(new SphereGeometry(0.05, 8, 6)), blinkMaterial);
  blink.name = 'blink';
  blink.position.set(0, -0.06, 0);
  group.add(blink);
  // The pose sets the figure's own scale and turn: hang the station inside it.
  const figure = new Group();
  figure.add(group);
  root.add(figure);
  noCulling(root);
  return {
    kind: 'station',
    root,
    figures: [figure],
    animate(seconds, still, effect) {
      if (!still) group.rotation.y = seconds * 0.15;
      // A greeting: three quick flashes a second during the act.
      blink.visible = effect > 0 && (still || Math.sin(seconds * Math.PI * 6) > 0);
    },
    dispose: kit.dispose,
  };
}

/** A V of seven grey-brown geese with black necks. */
function buildGeese(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-geese';
  const figures: Object3D[] = [];
  const flock: BendyWing[][] = [];
  for (let i = 0; i < FIGURE_COUNT.geese; i++) {
    const goose = new Group();
    goose.name = 'goose';
    const body = kit.part('goose-body');
    body.add(new SphereGeometry(0.04, 10, 6).scale(1, 0.8, 1.9), COLOUR.goose);
    body.add(
      new CylinderGeometry(0.01, 0.012, 0.08, 6).rotateX(Math.PI / 2),
      COLOUR.gooseDark,
      0,
      0.01,
      0.1,
    );
    body.add(new SphereGeometry(0.017, 8, 6), COLOUR.gooseDark, 0, 0.015, 0.145);
    body.add(new ConeGeometry(0.006, 0.03, 6).rotateX(Math.PI / 2), COLOUR.black, 0, 0.012, 0.17);
    goose.add(body.done());
    const { group: pair, wings } = birdWings(kit, {
      span: 0.2,
      chord: 0.08,
      covert: COLOUR.goose,
      flight: COLOUR.gooseFlight,
      fingers: 4,
    });
    pair.position.y = 0.012;
    goose.add(pair);
    flock.push(wings);
    root.add(goose);
    figures.push(goose);
  }
  noCulling(root);
  return {
    kind: 'geese',
    root,
    figures,
    animate(seconds, still) {
      flock.forEach((wings, i) => {
        const beat = gooseBeat(seconds, i, still);
        for (const wing of wings) wing.bend(beat);
      });
    },
    dispose: kit.dispose,
  };
}

/** Five party balloons on strings. */
function buildBalloons(): BuiltEncounter {
  const kit = createKit(SELF_GLOW);
  const root = new Group();
  root.name = 'encounter-balloons';
  const figures: Object3D[] = [];
  for (let i = 0; i < FIGURE_COUNT.balloons; i++) {
    const balloon = kit.part('balloon');
    const colour = BALLOON_COLOURS[i % BALLOON_COLOURS.length] ?? COLOUR.trailRed;
    balloon.add(new SphereGeometry(0.07, 14, 10).scale(1, 1.2, 1), colour);
    balloon.add(new ConeGeometry(0.012, 0.02, 6).rotateX(Math.PI), colour, 0, -0.09, 0);
    balloon.add(new CylinderGeometry(0.002, 0.002, 0.3, 4), COLOUR.string, 0, -0.25, 0);
    const group = balloon.done();
    root.add(group);
    figures.push(group);
  }
  noCulling(root);
  return {
    kind: 'balloons',
    root,
    figures,
    animate(seconds, still) {
      if (still) return;
      figures.forEach((f, i) => {
        f.rotation.z = 0.12 * Math.sin(seconds * 1.3 + i);
      });
    },
    dispose: kit.dispose,
  };
}

/**
 * Build the figures of a kind. The parallel visitor is the gift-bringer *not* watched: Ježíšek for
 * Santa, Santa's sleigh for Ježíšek, with reindeer when a loaded `herd` is lent.
 */
export function buildEncounter(
  kind: EncounterKind,
  watched: Bringer,
  herd: Herd | null = null,
): BuiltEncounter {
  switch (kind) {
    case 'jets':
      return buildJets();
    case 'ufo':
      return buildUfo();
    case 'parallel':
      return buildParallel(watched, herd);
    case 'stork':
      return buildStork();
    case 'station':
      return buildStation();
    case 'geese':
      return buildGeese();
    case 'balloons':
      return buildBalloons();
  }
}
