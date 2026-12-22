// Ježíšek, the Christ Child (specs/012 US3, research R3), built from three.js shapes in the same
// gentle, toy-like style as the sleigh: a small child in a white robe with a gold hem, golden hair
// and a gold halo, standing on a little white cloud, two small angels with white wings and gold
// halos beside him, and a soft warm glow around the group. Calm and dignified: no faces drawn, no
// comic proportions (FR-010).
//
// Built in team space (layout.ts: +Z forward, +Y up, +X left, the team one unit long and centred
// on his position), so the existing placement and size rules apply unchanged.
import { bendyWing, type BendyWing } from './bendyWing.ts';
import {
  AdditiveBlending,
  BufferGeometry,
  CapsuleGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The named parts (tests and debugging read these, contracts/ui-and-prefs.md). */
export const JEZISEK_PARTS = [
  'child',
  'robe',
  'halo',
  'cloud',
  'angel-left',
  'angel-right',
  'glow',
] as const;

/** Self-glow, as a fraction of each colour: he is the brightest thing on the night globe. */
const SELF_GLOW = 0.55;

const COLOUR = {
  robe: 0xfbf8f1,
  hem: 0xe8b93c,
  skin: 0xf3cfae,
  hair: 0xe9c25a,
  halo: 0xffd76a,
  cloud: 0xf4f6fb,
  wing: 0xffffff,
  angelRobe: 0xf1f3fa,
  glow: 0xffe7a6,
} as const;

export interface BuiltJezisek {
  root: Group;
  /** Part names for `__SANTA_MODEL_PARTS__`. */
  parts: string[];
  /** The group that floats (everything but the lights). */
  body: Group;
  /** The angels' wings, to beat or rest (bendyWing.ts). */
  wings: BendyWing[];
  dispose(): void;
}

/** A bell-shaped robe from `bottom` to `top` (y), widest at the hem. */
function robeShape(bottom: number, top: number, hemRadius: number, neckRadius: number) {
  const h = top - bottom;
  const points = [
    new Vector2(0, 0),
    new Vector2(hemRadius, 0),
    new Vector2(hemRadius * 0.92, h * 0.25),
    new Vector2(hemRadius * 0.7, h * 0.6),
    new Vector2(neckRadius * 1.4, h * 0.9),
    new Vector2(neckRadius, h),
    new Vector2(0, h),
  ];
  const lathe = new LatheGeometry(points, 24);
  lathe.translate(0, bottom, 0);
  return lathe;
}

const ANGEL_WING_SPAN = 0.095;

/** An angel's wing standing in the XY plane: a rounded arm and feathers fanning out to the tip. */
function angelWing(): BufferGeometry {
  const parts: BufferGeometry[] = [
    new SphereGeometry(1, 14, 6)
      .scale(ANGEL_WING_SPAN * 0.52, 0.0095, 0.0075)
      .translate(ANGEL_WING_SPAN * 0.5, 0, 0),
  ];
  const FEATHERS = 7;
  for (let i = 0; i < FEATHERS; i++) {
    const t = i / (FEATHERS - 1);
    // Short and hanging at the shoulder, long and pointing outwards at the tip.
    const length = 0.02 + 0.017 * t;
    const angle = -Math.PI / 2 + 1.1 * t ** 1.5;
    parts.push(
      new SphereGeometry(1, 8, 5)
        .scale(length, 0.0085, 0.004)
        .translate(length * 0.85, 0, -0.001 * i)
        .rotateZ(angle)
        .translate(ANGEL_WING_SPAN * (0.12 + 0.82 * t), 0, 0),
    );
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** Makes a mesh from a geometry and a colour; the caller owns (and frees) both. */
export type MeshMaker = (geometry: BufferGeometry, colour: number) => Mesh;

/** Robe hem height of a small angel: stand it on the ground by lowering it this much. */
export const ANGEL_HEM_Y = 0.16;

/**
 * A small angel (white robe, golden hair, gold halo, two wings), facing +Z with the hem at
 * ANGEL_HEM_Y and the head at about 0.3. Shared with the refreshment stands and the air-drop
 * carriers (specs/016 research R6), so every angel looks the same.
 */
export function angelFigure(mesh: MeshMaker, name: string): { group: Group; wings: BendyWing[] } {
  const at = <T extends Object3D>(object: T, x: number, y: number, z: number): T => {
    object.position.set(x, y, z);
    return object;
  };
  const group = new Group();
  group.name = name;
  group.add(mesh(robeShape(ANGEL_HEM_Y, 0.27, 0.045, 0.02), COLOUR.angelRobe));
  group.add(at(mesh(new SphereGeometry(0.027, 16, 12), COLOUR.skin), 0, 0.295, 0));
  group.add(
    at(
      mesh(new SphereGeometry(0.029, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), COLOUR.hair),
      0,
      0.298,
      -0.004,
    ),
  );
  group.add(at(mesh(new TorusGeometry(0.036, 0.036 * 0.12, 8, 32), COLOUR.halo), 0, 0.305, -0.02));
  const wings: BendyWing[] = [];
  for (const wingSide of [1, -1] as const) {
    const wing = bendyWing({
      parts: [{ geometry: angelWing(), colour: COLOUR.wing }],
      span: ANGEL_WING_SPAN,
      side: wingSide,
      // Held high at the shoulder, arching over to a hanging tip.
      curve: (s) => 0.95 - 1.1 * s,
      make: mesh,
    });
    group.add(at(wing.group, wingSide * 0.012, 0.25, -0.025));
    wings.push(wing);
  }
  return { group, wings };
}

export function buildJezisek(): BuiltJezisek {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const standard = new Map<number, MeshStandardMaterial>();

  const material = (colour: number) => {
    let found = standard.get(colour);
    if (!found) {
      found = new MeshStandardMaterial({ color: colour, roughness: 0.55, metalness: 0.05 });
      found.emissive.copy(found.color).multiplyScalar(SELF_GLOW);
      standard.set(colour, found);
      materials.add(found);
    }
    return found;
  };
  const mesh = (geometry: BufferGeometry, colour: number) => {
    geometries.add(geometry);
    return new Mesh(geometry, material(colour));
  };
  const named = (name: string, ...children: Object3D[]) => {
    const group = new Group();
    group.name = name;
    if (children.length > 0) group.add(...children);
    return group;
  };
  const at = <T extends Object3D>(object: T, x: number, y: number, z: number): T => {
    object.position.set(x, y, z);
    return object;
  };
  /** A halo ring facing forward (in the XY plane), behind a head at (x, y, z). */
  const halo = (radius: number, x: number, y: number, z: number) =>
    at(mesh(new TorusGeometry(radius, radius * 0.12, 8, 32), COLOUR.halo), x, y, z);

  // The child, standing on the cloud.
  const feet = 0.12;
  const robe = named('robe', mesh(robeShape(feet, 0.31, 0.07, 0.03), COLOUR.robe));
  robe.add(
    at(
      mesh(new TorusGeometry(0.068, 0.006, 6, 32).rotateX(Math.PI / 2), COLOUR.hem),
      0,
      feet + 0.004,
      0,
    ),
  );
  const headY = 0.35;
  const head = at(mesh(new SphereGeometry(0.042, 20, 16), COLOUR.skin), 0, headY, 0.004);
  // Golden hair: the back and top of the head.
  const hair = at(
    mesh(new SphereGeometry(0.046, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), COLOUR.hair),
    0,
    headY + 0.004,
    -0.006,
  );
  const arm = (side: 1 | -1) => {
    const sleeve = mesh(new CapsuleGeometry(0.014, 0.06, 4, 10), COLOUR.robe);
    sleeve.rotation.x = Math.PI / 2.6;
    sleeve.rotation.z = side * 0.25;
    at(sleeve, side * 0.04, 0.255, 0.035);
    const hand = at(mesh(new SphereGeometry(0.014, 12, 10), COLOUR.skin), side * 0.03, 0.24, 0.07);
    return [sleeve, hand];
  };
  const childHalo = named('halo', halo(0.058, 0, headY + 0.012, -0.03));
  const child = named('child', robe, head, hair, ...arm(1), ...arm(-1), childHalo);

  // The cloud: soft white puffs under his feet.
  const puffs: [number, number, number, number][] = [
    [0, 0.07, 0, 0.075],
    [0.09, 0.06, 0.02, 0.06],
    [-0.09, 0.06, 0.02, 0.06],
    [0.05, 0.05, -0.07, 0.055],
    [-0.05, 0.05, -0.07, 0.055],
    [0.15, 0.045, -0.02, 0.045],
    [-0.15, 0.045, -0.02, 0.045],
  ];
  const cloud = named(
    'cloud',
    ...puffs.map(([x, y, z, r]) => at(mesh(new SphereGeometry(r, 18, 12), COLOUR.cloud), x, y, z)),
  );

  // Two small angels, behind and to either side.
  const wings: BuiltJezisek['wings'] = [];
  const angel = (side: 1 | -1) => {
    const figure = angelFigure(mesh, side === 1 ? 'angel-left' : 'angel-right');
    wings.push(...figure.wings);
    return at(figure.group, side * 0.22, 0.02, -0.08);
  };

  // A soft warm glow: nested, very faint additive spheres whose overlap fades smoothly outwards
  // (no billboards: the layer draws with a clip-space camera), never written to depth so nothing
  // hides behind it.
  const glow = named('glow');
  const GLOW_LAYERS = 9;
  for (let layer = 0; layer < GLOW_LAYERS; layer++) {
    const radius = 0.07 + (0.25 * (layer + 1)) / GLOW_LAYERS;
    const opacity = 0.035;
    const geometry = new SphereGeometry(radius, 32, 20);
    geometries.add(geometry);
    const haze = new MeshBasicMaterial({
      color: COLOUR.glow,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    materials.add(haze);
    glow.add(at(new Mesh(geometry, haze), 0, 0.22, 0));
  }

  const body = new Group();
  body.add(child, cloud, angel(1), angel(-1), glow);

  const root = new Group();
  root.add(body);
  root.traverse((object) => {
    object.frustumCulled = false;
  });

  return {
    root,
    parts: [...JEZISEK_PARTS],
    body,
    wings,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
