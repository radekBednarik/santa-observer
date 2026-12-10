// The air-drop helpers and the drink mug (specs/016 US2, research R6): Santa's elf in a small
// vintage red-and-green biplane with a basket on a rope, and Ježíšek's two angels carrying the
// basket between them on ribbons. Built from three.js shapes in the same toy-like style as the
// sleigh (no downloads). Model space is team space (layout.ts: +Z forward, +Y up, +X left, the team
// one unit long); the helper's origin is where the rope or ribbons start, the helper sits above
// it, and the basket hangs `dropLength · basketDrop` below it (refreshmentPose.ts DROP_LENGTH).
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { createKit } from './homeModel.ts';
import { angelFigure, ANGEL_HEM_Y } from './jezisekModel.ts';

export type DrinkKind = 'santa' | 'jezisek';

export const BIPLANE_PARTS = [
  'fuselage',
  'wings',
  'tail',
  'propeller',
  'pilot',
  'rope',
  'basket',
] as const;
export const ANGEL_CARRIER_PARTS = ['angel-left', 'angel-right', 'ribbons', 'basket'] as const;

/** Self-glow, as a fraction of each colour, so the helpers read on the dark night globe. */
const SELF_GLOW = 0.4;

const COLOUR = {
  planeRed: 0xc8202c,
  planeGreen: 0x1f7a3a,
  strut: 0xe0b45a,
  prop: 0x6b4a2b,
  hub: 0xffc94a,
  tunic: 0x2e8b3a,
  hat: 0xd0152b,
  skin: 0xf1c7a1,
  goggles: 0x3a2a1a,
  rope: 0xe0b45a,
  ribbon: 0xffd76a,
  wicker: 0xb07a3c,
  wickerDark: 0x8a5a2b,
  /** Mugs: a red Christmas mug of creamy eggnog, a white one of dark cocoa. */
  santaMug: 0xc8202c,
  jezisekMug: 0xf6f1e6,
  eggnog: 0xf3e2a6,
  cocoa: 0x6b3e26,
  nutmeg: 0xb5742f,
  cream: 0xfffaf0,
} as const;

/** One piece of a mug: geometry (already placed) and its colour. */
export interface MugPiece {
  geometry: BufferGeometry;
  colour: number;
}

/**
 * A mug `height` tall standing on y = 0, handle towards +X: body, rim, handle and the drink's
 * surface (creamy eggnog with a pinch of nutmeg, or cocoa with a dollop of cream).
 */
export function mugPieces(kind: DrinkKind, height: number): MugPiece[] {
  const r = height * 0.38;
  const body = kind === 'santa' ? COLOUR.santaMug : COLOUR.jezisekMug;
  const drink = kind === 'santa' ? COLOUR.eggnog : COLOUR.cocoa;
  const pieces: MugPiece[] = [];
  const add = (geometry: BufferGeometry, colour: number, x: number, y: number, z: number) => {
    geometry.translate(x, y, z);
    pieces.push({ geometry, colour });
  };
  add(new CylinderGeometry(r, r * 0.92, height, 20), body, 0, height / 2, 0);
  add(new TorusGeometry(r, height * 0.035, 6, 20).rotateX(Math.PI / 2), body, 0, height, 0);
  // The handle: a half ring turned to bulge outwards (+X) from the side of the mug.
  const handle = new TorusGeometry(height * 0.22, height * 0.06, 8, 16, Math.PI);
  add(handle.rotateZ(-Math.PI / 2), body, r, height * 0.5, 0);
  add(new CylinderGeometry(r * 0.94, r * 0.94, height * 0.03, 20), drink, 0, height * 0.93, 0);
  if (kind === 'santa') {
    add(new SphereGeometry(height * 0.06, 8, 6), COLOUR.nutmeg, r * 0.3, height * 0.95, 0);
  } else {
    const dollop = new SphereGeometry(r * 0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    add(dollop, COLOUR.cream, 0, height * 0.94, 0);
  }
  return pieces;
}

/** A small mug (~0.06 team units) for the driver's or Ježíšek's hands while drinking. */
export function buildDrinkMug(kind: DrinkKind): Group {
  const group = new Group();
  group.name = 'drink-mug';
  const materials = new Map<number, MeshStandardMaterial>();
  for (const { geometry, colour } of mugPieces(kind, 0.06)) {
    let material = materials.get(colour);
    if (!material) {
      material = new MeshStandardMaterial({ color: colour, roughness: 0.6 });
      material.emissive.copy(material.color).multiplyScalar(SELF_GLOW);
      materials.set(colour, material);
    }
    group.add(new Mesh(geometry, material));
  }
  group.traverse((o) => {
    o.frustumCulled = false;
  });
  return group;
}

/** Frees the geometries and materials of a tree built here (e.g. from buildDrinkMug). */
export function disposeTree(root: Object3D): void {
  const materials = new Set<Material>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    const m = o.material as Material | Material[];
    for (const one of Array.isArray(m) ? m : [m]) materials.add(one);
  });
  for (const m of materials) m.dispose();
}

export interface HelperPoseInput {
  /** 0 = basket up at the helper, 1 = basket down at `dropLength`. */
  basketDrop: number;
  /** Team units from the helper's origin to the basket handle at basketDrop 1. */
  dropLength: number;
}

export interface BuiltHelper {
  root: Group;
  parts: string[];
  setPose(pose: HelperPoseInput): void;
  /** Propeller spin or wing beats at real time `seconds`; nothing moves when `still`. */
  animate(seconds: number, still: boolean): void;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);
const direction = new Vector3();

/** Stretch a unit-tall cylinder (centred on its origin, along Y) from `from` to `to`. */
function stretch(mesh: Object3D, from: Vector3, to: Vector3): void {
  direction.subVectors(to, from);
  const length = direction.length();
  mesh.visible = length > 1e-4;
  if (!mesh.visible) return;
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
  mesh.scale.set(1, length, 1);
}

type Kit = ReturnType<typeof createKit>;

/**
 * A wicker basket with a mug in it, handle top at the group's origin, hanging below it. Static,
 * so merged per colour.
 */
function basket(kit: Kit, kind: DrinkKind): Group {
  const part = kit.part('basket');
  const depth = 0.04;
  const bottom = -0.075;
  part.add(
    new CylinderGeometry(0.036, 0.028, depth, 14, 1, true),
    COLOUR.wicker,
    0,
    bottom + depth / 2,
    0,
  );
  part.add(new CylinderGeometry(0.028, 0.028, 0.004, 14), COLOUR.wickerDark, 0, bottom + 0.002, 0);
  part.add(
    new TorusGeometry(0.036, 0.004, 6, 18).rotateX(Math.PI / 2),
    COLOUR.wickerDark,
    0,
    bottom + depth,
    0,
  );
  // Woven bands round the side.
  part.add(
    new TorusGeometry(0.032, 0.0025, 4, 18).rotateX(Math.PI / 2),
    COLOUR.wickerDark,
    0,
    bottom + depth * 0.45,
    0,
  );
  // The handle: an arch over the top, its crown at the origin where the rope is tied.
  const handleRadius = 0.034;
  part.add(
    new TorusGeometry(handleRadius, 0.003, 6, 16, Math.PI),
    COLOUR.wickerDark,
    0,
    -handleRadius,
    0,
  );
  for (const { geometry, colour } of mugPieces(kind, 0.045)) {
    part.add(geometry, colour, 0, bottom + 0.004, 0);
  }
  return part.done();
}

/** Santa's helper: an elf in a red-and-green biplane, the basket on a rope beneath it. */
export function buildBiplane(): BuiltHelper {
  const kit = createKit(SELF_GLOW);
  // The plane sits above the origin, where the rope leaves the belly: the lower wing at y ≈ 0.03.
  const belly = 0.045;
  const len = 0.34;

  const fuselage = kit.part('fuselage');
  const body = new CylinderGeometry(0.035, 0.018, len, 14).rotateX(Math.PI / 2);
  fuselage.add(body, COLOUR.planeRed, 0, belly + 0.035, 0);
  // The engine cowling and a gold nose ring.
  fuselage.add(
    new CylinderGeometry(0.04, 0.038, 0.05, 14).rotateX(Math.PI / 2),
    COLOUR.planeGreen,
    0,
    belly + 0.035,
    len / 2 - 0.01,
  );
  fuselage.add(
    new TorusGeometry(0.038, 0.005, 6, 18),
    COLOUR.hub,
    0,
    belly + 0.035,
    len / 2 + 0.016,
  );
  // Landing wheels on little legs.
  for (const side of [1, -1] as const) {
    fuselage.add(
      new CylinderGeometry(0.003, 0.003, 0.04, 5),
      COLOUR.strut,
      side * 0.03,
      belly - 0.005,
      0.07,
    );
    fuselage.add(
      new CylinderGeometry(0.014, 0.014, 0.008, 12).rotateZ(Math.PI / 2),
      COLOUR.goggles,
      side * 0.035,
      belly - 0.025,
      0.07,
    );
  }

  const wings = kit.part('wings');
  const span = 0.5;
  const chord = 0.085;
  const lowerY = belly + 0.012;
  const upperY = belly + 0.105;
  wings.add(new BoxGeometry(span, 0.008, chord), COLOUR.planeGreen, 0, lowerY, 0.06);
  wings.add(new BoxGeometry(span * 1.04, 0.008, chord), COLOUR.planeGreen, 0, upperY, 0.07);
  // Red wing tips, so the plane reads as red and green from above.
  for (const side of [1, -1] as const) {
    wings.add(
      new BoxGeometry(0.04, 0.009, chord + 0.002),
      COLOUR.planeRed,
      side * (span * 0.52 - 0.02),
      upperY,
      0.07,
    );
    wings.add(
      new BoxGeometry(0.04, 0.009, chord + 0.002),
      COLOUR.planeRed,
      side * (span * 0.5 - 0.02),
      lowerY,
      0.06,
    );
    // Interplane struts, near the tips and by the fuselage.
    for (const x of [0.18, 0.06]) {
      for (const dz of [-0.025, 0.025]) {
        wings.add(
          new CylinderGeometry(0.003, 0.003, upperY - lowerY, 5),
          COLOUR.strut,
          side * x,
          (upperY + lowerY) / 2,
          0.065 + dz,
        );
      }
    }
  }

  const tail = kit.part('tail');
  const tailZ = -len / 2 + 0.02;
  tail.add(new BoxGeometry(0.15, 0.006, 0.05), COLOUR.planeGreen, 0, belly + 0.04, tailZ);
  const fin = new BoxGeometry(0.006, 0.06, 0.05);
  tail.add(fin, COLOUR.planeRed, 0, belly + 0.07, tailZ);

  // The propeller: two blades and a hub, spun about +Z by `animate`.
  const propellerPart = kit.part('propeller');
  propellerPart.add(new BoxGeometry(0.012, 0.13, 0.006), COLOUR.prop);
  propellerPart.add(
    new ConeGeometry(0.012, 0.025, 10).rotateX(Math.PI / 2),
    COLOUR.hub,
    0,
    0,
    0.01,
  );
  const propeller = propellerPart.done();
  propeller.position.set(0, belly + 0.035, len / 2 + 0.025);

  // The elf pilot, head and shoulders above the open cockpit behind the wings.
  const pilot = kit.part('pilot');
  const seatZ = -0.03;
  const seatY = belly + 0.07;
  pilot.add(new SphereGeometry(0.022, 10, 8), COLOUR.tunic, 0, seatY, seatZ);
  pilot.add(new SphereGeometry(0.016, 12, 10), COLOUR.skin, 0, seatY + 0.03, seatZ);
  const hat = new ConeGeometry(0.014, 0.04, 10);
  hat.rotateX(-0.6); // blown back by the wind
  pilot.add(hat, COLOUR.hat, 0, seatY + 0.055, seatZ - 0.01);
  pilot.add(
    new TorusGeometry(0.016, 0.003, 6, 16, Math.PI).rotateX(-0.2),
    COLOUR.goggles,
    0,
    seatY + 0.033,
    seatZ + 0.004,
  );
  // The cockpit rim.
  pilot.add(
    new TorusGeometry(0.028, 0.004, 6, 16).rotateX(Math.PI / 2),
    COLOUR.goggles,
    0,
    belly + 0.07,
    seatZ,
  );

  const ropePart = kit.part('rope');
  const ropeMesh = new Mesh(
    kit.keep(new CylinderGeometry(0.0025, 0.0025, 1, 6)),
    kit.material(COLOUR.rope),
  );
  ropePart.group.add(ropeMesh);

  const basketGroup = basket(kit, 'santa');

  const root = new Group();
  root.add(
    fuselage.done(),
    wings.done(),
    tail.done(),
    propeller,
    pilot.done(),
    ropePart.done(),
    basketGroup,
  );
  root.traverse((o) => {
    o.frustumCulled = false;
  });

  const from = new Vector3(0, belly, 0);
  const to = new Vector3();
  const setPose = ({ basketDrop, dropLength }: HelperPoseInput) => {
    const y = -dropLength * Math.min(1, Math.max(0, basketDrop));
    basketGroup.position.set(0, y, 0);
    to.set(0, y, 0);
    stretch(ropeMesh, from, to);
  };
  setPose({ basketDrop: 0, dropLength: 0 });

  return {
    root,
    parts: [...BIPLANE_PARTS],
    setPose,
    animate(seconds, still) {
      if (still) return;
      // About five turns a second: reads as a spin without strobing at 60 fps.
      propeller.rotation.z = (seconds * 31) % (2 * Math.PI);
    },
    dispose: kit.dispose,
  };
}

/** Ježíšek's helpers: two small angels, the basket hanging between them on ribbons. */
export function buildAngelCarriers(): BuiltHelper {
  const kit = createKit(SELF_GLOW);
  const make = (geometry: BufferGeometry, colour: number) =>
    new Mesh(kit.keep(geometry), kit.material(colour));

  const wings: { pivot: Object3D; side: 1 | -1 }[] = [];
  // Hems just above the origin, where the ribbons are held.
  const gap = 0.07;
  const angel = (side: 1 | -1) => {
    const figure = angelFigure(make, side === 1 ? 'angel-left' : 'angel-right');
    wings.push(...figure.wings);
    figure.group.position.set(side * gap, -ANGEL_HEM_Y + 0.02, 0);
    // Turned a little towards each other, as if carrying something together.
    figure.group.rotation.y = -side * 0.35;
    return figure.group;
  };
  const left = angel(1);
  const right = angel(-1);

  const ribbonsPart = kit.part('ribbons');
  const ribbonGeometry = kit.keep(new CylinderGeometry(0.003, 0.003, 1, 6));
  const ribbonMaterial = kit.material(COLOUR.ribbon);
  const ribbons = ([1, -1] as const).map((side) => {
    const ribbon = new Mesh(ribbonGeometry, ribbonMaterial);
    ribbonsPart.group.add(ribbon);
    // From the angel's hands to the side of the basket handle.
    return { ribbon, from: new Vector3(side * (gap - 0.02), 0.06, 0.02), to: new Vector3() };
  });

  const basketGroup = basket(kit, 'jezisek');

  const root = new Group();
  root.add(left, right, ribbonsPart.done(), basketGroup);
  root.traverse((o) => {
    o.frustumCulled = false;
  });

  const setPose = ({ basketDrop, dropLength }: HelperPoseInput) => {
    const y = -dropLength * Math.min(1, Math.max(0, basketDrop));
    basketGroup.position.set(0, y, 0);
    ribbons.forEach(({ ribbon, from, to }, i) => {
      to.set(i === 0 ? 0.01 : -0.01, y, 0);
      stretch(ribbon, from, to);
    });
  };
  setPose({ basketDrop: 0, dropLength: 0 });

  return {
    root,
    parts: [...ANGEL_CARRIER_PARTS],
    setPose,
    animate(seconds, still) {
      if (still) return;
      // Quicker than Ježíšek's own angels (specs/012): they are carrying a load.
      const angle = 0.5 * Math.sin(2 * Math.PI * 2.2 * seconds);
      for (const { pivot, side } of wings) pivot.rotation.z = side * angle;
    },
    dispose: kit.dispose,
  };
}
