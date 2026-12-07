// The sleigh, Santa, reins and sack (specs/011 US2, research R4), built from three.js shapes
// instead of downloaded models. Modelled on classic Christmas-card sleighs: a red body with a
// high scrolled front and gold trim, runners curling up at the front, Santa seated on the front
// bench holding the reins, and a big sack with presents piled behind him.
//
// Designed in sleigh units (anchors.ts LOCAL: one unit long, +Z forward, +Y up, +X left) and
// placed in team space by the layout; the reins are built in team space, from Santa's hands to
// the harness of the nearest reindeer pair.
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { LOCAL, sleighAnchors } from './anchors.ts';
import { WRAPPING } from './gifts.ts';
import type { TeamLayout, Triple } from './layout.ts';

export { sleighAnchors } from './anchors.ts';

/** The named parts, in the order they are added to the root (tests and debugging read these). */
export const SLEIGH_PARTS = ['sleigh-body', 'runners', 'bench', 'santa', 'reins', 'sack'] as const;

/** Self-glow, as a fraction of each colour, so the sleigh reads on the dark night globe. */
const SELF_GLOW = 0.35;

const COLOUR = {
  lacquer: 0xb3121f,
  gold: 0xffc94a,
  velvet: 0x1f7a3a,
  suit: 0xd0152b,
  fur: 0xf8f8f8,
  skin: 0xf1c7a1,
  nose: 0xe89a8a,
  boot: 0x1c1c1c,
  belt: 0x202020,
  sack: 0xa0582d,
  rope: 0xe0b45a,
  rein: 0xc8915a,
} as const;

export interface BuiltSleigh {
  root: Group;
  dispose(): void;
}

export function buildSleigh(layout: TeamLayout): BuiltSleigh {
  const geometries = new Set<BufferGeometry>();
  const materials = new Map<string, MeshStandardMaterial>();

  const material = (colour: number, roughness = 0.6, metalness = 0) => {
    const key = [colour, roughness, metalness].join('/');
    let found = materials.get(key);
    if (!found) {
      found = new MeshStandardMaterial({ color: colour, roughness, metalness });
      found.emissive.copy(found.color).multiplyScalar(SELF_GLOW);
      materials.set(key, found);
    }
    return found;
  };
  const mesh = (geometry: BufferGeometry, colour: number, roughness?: number, metal?: number) => {
    geometries.add(geometry);
    return new Mesh(geometry, material(colour, roughness, metal));
  };
  const at = <T extends Object3D>(object: T, x: number, y: number, z: number): T => {
    object.position.set(x, y, z);
    return object;
  };
  const up = new Vector3(0, 1, 0);
  /** A cylinder from a to b. */
  const limb = (a: Triple, b: Triple, radius: number, colour: number) => {
    const start = new Vector3(...a);
    const end = new Vector3(...b);
    const direction = end.clone().sub(start);
    const part = mesh(new CylinderGeometry(radius, radius, direction.length(), 12), colour);
    part.position.copy(start).add(end).multiplyScalar(0.5);
    part.quaternion.copy(new Quaternion().setFromUnitVectors(up, direction.normalize()));
    return part;
  };
  const curve = (points: Triple[]) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const tube = (path: CatmullRomCurve3, radius: number, colour: number, metal = 0) =>
    mesh(new TubeGeometry(path, 48, radius, 8, false), colour, 0.4, metal);
  /** A sleigh-units part group, placed and scaled into team space. */
  const part = (name: string) => {
    const group = new Group();
    group.name = name;
    group.position.set(...layout.sleigh.position);
    group.scale.setScalar(layout.sleigh.scale);
    return group;
  };
  const deck = LOCAL.deck[1];

  // Body: a side profile (z, y) extruded across the width, rotated so the profile's x is +Z.
  const body = part('sleigh-body');
  const profile = new Shape();
  profile.moveTo(-0.48, 0.12);
  profile.lineTo(0.28, 0.12);
  profile.bezierCurveTo(0.4, 0.12, 0.47, 0.26, 0.45, 0.4);
  profile.bezierCurveTo(0.44, 0.5, 0.36, 0.55, 0.31, 0.5);
  profile.bezierCurveTo(0.27, 0.46, 0.27, 0.36, 0.22, deck);
  profile.lineTo(-0.36, deck);
  profile.bezierCurveTo(-0.42, deck, -0.44, 0.36, -0.5, 0.4);
  profile.bezierCurveTo(-0.54, 0.42, -0.56, 0.36, -0.52, 0.34);
  profile.bezierCurveTo(-0.5, 0.3, -0.5, 0.2, -0.48, 0.12);
  const width = 0.42;
  const shell = new ExtrudeGeometry(profile, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  shell.translate(0, 0, -width / 2);
  shell.rotateY(-Math.PI / 2);
  body.add(mesh(shell, COLOUR.lacquer, 0.35, 0.1));
  const edge: [number, number][] = [
    [-0.52, 0.35],
    [-0.5, 0.405],
    [-0.42, 0.3],
    [-0.36, deck + 0.008],
    [0.22, deck + 0.008],
    [0.29, 0.4],
    [0.33, 0.51],
    [0.41, 0.52],
    [0.455, 0.4],
  ];
  for (const side of [1, -1]) {
    const x = side * (width / 2 + 0.014);
    body.add(tube(curve(edge.map(([z, y]): Triple => [x, y, z])), 0.012, COLOUR.gold, 0.6));
    // A gold scroll on each side panel.
    const scroll = mesh(
      new TorusGeometry(0.05, 0.009, 8, 24, Math.PI * 1.6),
      COLOUR.gold,
      0.4,
      0.6,
    );
    scroll.rotation.y = Math.PI / 2;
    body.add(at(scroll, x, 0.2, -0.02));
    const flourish = mesh(
      new TorusGeometry(0.035, 0.008, 8, 20, Math.PI * 1.5),
      COLOUR.gold,
      0.4,
      0.6,
    );
    flourish.rotation.set(0, Math.PI / 2, Math.PI);
    body.add(at(flourish, x, 0.2, 0.12));
  }

  // Runners: along the ground, curling up and back at the front; struts up to the body.
  const runners = part('runners');
  const runnerPath: [number, number][] = [
    [-0.55, 0.07],
    [-0.5, 0.02],
    [-0.4, 0],
    [0.3, 0],
    [0.42, 0.03],
    [0.5, 0.12],
    [0.5, 0.22],
    [0.44, 0.26],
    [0.4, 0.21],
    [0.44, 0.17],
  ];
  for (const side of [1, -1]) {
    const x = side * 0.2;
    runners.add(tube(curve(runnerPath.map(([z, y]): Triple => [x, y, z])), 0.02, COLOUR.gold, 0.6));
    for (const z of [-0.35, 0, 0.25])
      runners.add(limb([x, 0, z], [x, 0.13, z], 0.012, COLOUR.gold));
  }

  // Bench just behind the front dash, with a low backrest between Santa and the sack.
  const bench = part('bench');
  const seatTop = LOCAL.benchTop[1];
  bench.add(
    at(
      mesh(new BoxGeometry(0.36, seatTop - deck, 0.18), COLOUR.velvet),
      0,
      (deck + seatTop) / 2,
      0.11,
    ),
  );
  bench.add(at(mesh(new BoxGeometry(0.36, 0.16, 0.03), COLOUR.velvet), 0, seatTop + 0.06, 0.015));

  // Santa, seated: legs bent over the bench front, hands forward holding the reins.
  const santa = part('santa');
  const [, hipY, hipZ] = LOCAL.hip;
  for (const side of [1, -1]) {
    const x = side * 0.055;
    const knee: Triple = [x, hipY + 0.02, 0.24];
    const ankle: Triple = [x, 0.29, 0.29];
    santa.add(limb([x, hipY + 0.01, hipZ], knee, 0.042, COLOUR.suit));
    santa.add(at(mesh(new SphereGeometry(0.043, 12, 8), COLOUR.suit), ...knee));
    santa.add(limb(knee, ankle, 0.036, COLOUR.suit));
    santa.add(at(mesh(new CylinderGeometry(0.042, 0.042, 0.03, 12), COLOUR.fur), ...ankle));
    santa.add(at(mesh(new BoxGeometry(0.06, 0.05, 0.1), COLOUR.boot), x, 0.275, 0.31));

    const shoulder: Triple = [side * 0.09, 0.53, 0.09];
    const elbow: Triple = [side * 0.11, 0.46, 0.17];
    const hand: Triple = side === 1 ? LOCAL.hands.left : LOCAL.hands.right;
    const wrist: Triple = [
      elbow[0] + (hand[0] - elbow[0]) * 0.8,
      elbow[1] + (hand[1] - elbow[1]) * 0.8,
      elbow[2] + (hand[2] - elbow[2]) * 0.8,
    ];
    santa.add(at(mesh(new SphereGeometry(0.035, 12, 8), COLOUR.suit), ...shoulder));
    santa.add(limb(shoulder, elbow, 0.03, COLOUR.suit));
    santa.add(at(mesh(new SphereGeometry(0.03, 12, 8), COLOUR.suit), ...elbow));
    santa.add(limb(elbow, wrist, 0.028, COLOUR.suit));
    santa.add(at(mesh(new SphereGeometry(0.031, 12, 8), COLOUR.fur), ...wrist));
    santa.add(at(mesh(new SphereGeometry(0.029, 12, 8), COLOUR.boot), ...hand));
  }
  const torso = mesh(new CapsuleGeometry(0.085, 0.1, 6, 16), COLOUR.suit);
  torso.rotation.x = -0.12;
  santa.add(at(torso, 0, 0.46, 0.09));
  santa.add(at(mesh(new CylinderGeometry(0.096, 0.096, 0.026, 20), COLOUR.fur), 0, 0.38, 0.09));
  santa.add(at(mesh(new BoxGeometry(0.03, 0.15, 0.012), COLOUR.fur), 0, 0.47, 0.176));
  santa.add(at(mesh(new CylinderGeometry(0.089, 0.089, 0.024, 20), COLOUR.belt), 0, 0.43, 0.09));
  santa.add(at(mesh(new BoxGeometry(0.04, 0.032, 0.012), COLOUR.gold, 0.3, 0.7), 0, 0.43, 0.182));
  santa.add(at(mesh(new SphereGeometry(0.052, 16, 12), COLOUR.skin), 0, 0.6, 0.1));
  const beard = mesh(new SphereGeometry(0.055, 16, 12), COLOUR.fur);
  beard.scale.set(1, 1.15, 0.75);
  santa.add(at(beard, 0, 0.565, 0.135));
  santa.add(at(mesh(new SphereGeometry(0.013, 8, 6), COLOUR.nose), 0, 0.605, 0.152));
  const brim = mesh(new TorusGeometry(0.052, 0.016, 8, 20), COLOUR.fur);
  brim.rotation.x = Math.PI / 2;
  santa.add(at(brim, 0, 0.64, 0.1));
  const hat = mesh(new ConeGeometry(0.055, 0.12, 16), COLOUR.suit);
  hat.rotation.x = -0.5;
  santa.add(at(hat, 0, 0.69, 0.09));
  const tilt = new Vector3(0, 0.06, 0).applyAxisAngle(new Vector3(1, 0, 0), -0.5);
  santa.add(
    at(mesh(new SphereGeometry(0.021, 10, 8), COLOUR.fur), 0, 0.69 + tilt.y, 0.09 + tilt.z),
  );

  // Reins: from each hand, sagging a little, to the harness; two gold bells on each.
  const reins = new Group();
  reins.name = 'reins';
  const anchors = sleighAnchors(layout);
  for (const side of ['left', 'right'] as const) {
    const from = anchors.hands[side];
    const to = anchors.harness[side];
    const mid: Triple = [
      (from[0] + to[0]) / 2,
      (from[1] + to[1]) / 2 - 0.012,
      (from[2] + to[2]) / 2,
    ];
    const path = curve([from, mid, to]);
    const rein = tube(path, 0.0035, COLOUR.rein);
    for (const t of [0.45, 0.7]) {
      const bell = mesh(new SphereGeometry(0.006, 8, 6), COLOUR.gold, 0.3, 0.7);
      bell.position.copy(path.getPoint(t));
      rein.add(bell);
    }
    reins.add(rein);
  }

  // The sack: a lumpy lathe with a tied neck, presents peeking out, and a pile around it.
  const sack = part('sack');
  const [, , sackZ] = LOCAL.sackCentre;
  const height = LOCAL.sackTop[1] - deck;
  const outline: [number, number][] = [
    [0, 0],
    [0.14, 0.01],
    [0.2, 0.08],
    [0.21, 0.16],
    [0.18, 0.24],
    [0.1, 0.29],
    [0.045, 0.31],
    [0.05, 0.34],
    [0.07, 0.36],
    [0.04, 0.38],
    [0.001, 0.38],
  ];
  const stretch = height / 0.38;
  const lathe = new LatheGeometry(
    outline.map(([r, y]) => new Vector2(r, y * stretch)),
    24,
  );
  const positions = lathe.attributes.position;
  if (positions) {
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      const bulge = 1 + 0.07 * Math.sin(3 * Math.atan2(z, x) + y * 9);
      positions.setXYZ(i, x * bulge, y, z * bulge * 0.92);
    }
    lathe.computeVertexNormals();
  }
  sack.add(at(mesh(lathe, COLOUR.sack, 0.9), 0, deck, sackZ));
  const tie = mesh(new TorusGeometry(0.05, 0.013, 8, 20), COLOUR.rope);
  tie.rotation.x = Math.PI / 2;
  sack.add(at(tie, 0, deck + 0.31 * stretch, sackZ));

  const present = (size: number, paper: number, x: number, y: number, z: number, yaw: number) => {
    const gift = new Group();
    gift.add(mesh(new BoxGeometry(size, size, size), paper, 0.6));
    const band = WRAPPING[3] === paper || paper === 0xf4f4f4 ? 0xd62839 : COLOUR.gold;
    gift.add(mesh(new BoxGeometry(size * 1.04, size * 1.04, size * 0.22), band, 0.35, 0.3));
    gift.add(mesh(new BoxGeometry(size * 0.22, size * 1.04, size * 1.04), band, 0.35, 0.3));
    gift.position.set(x, y, z);
    gift.rotation.y = yaw;
    return gift;
  };
  const [red, green, blue, gold, purple, white] = WRAPPING;
  sack.add(present(0.1, red, 0.15, deck + 0.05, -0.42, 0.3));
  sack.add(present(0.12, green, -0.14, deck + 0.06, -0.4, -0.2));
  sack.add(present(0.08, gold, 0.16, deck + 0.04, -0.15, 0.6));
  sack.add(present(0.085, purple, -0.15, deck + 0.0425, -0.13, -0.5));
  const peek1 = present(0.07, blue, 0.03, LOCAL.sackTop[1] - 0.01, sackZ - 0.02, 0.4);
  peek1.rotation.z = 0.3;
  sack.add(peek1);
  const peek2 = present(0.06, white, -0.04, LOCAL.sackTop[1] - 0.02, sackZ + 0.03, -0.3);
  peek2.rotation.x = -0.3;
  sack.add(peek2);

  const root = new Group();
  root.add(body, runners, bench, santa, reins, sack);
  return {
    root,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const used of materials.values()) used.dispose();
    },
  };
}
