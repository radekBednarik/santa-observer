// Santa's floating home (specs/014 US1, research R6): a snowy sky island with a log house, a garage
// for the sleigh, stables for the nine reindeer, a lit Christmas tree, chimney smoke and three
// elves. Built from three.js shapes in the same toy-like style as the sleigh (no downloads,
// FR-016), in the home frame of homeLayout.ts. Static parts are merged per colour to keep the
// draw calls low (FR-017); the doors, smoke, tree lights and elves move.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  DoubleSide,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bulbGlow, elfPose, SMOKE_PUFFS, smokePuff } from '../home/homeAnimation.ts';
import {
  RIM,
  undersideRadius,
  type Footprint,
  type Island,
  type SantaHomeLayout,
} from '../home/homeLayout.ts';

/** The named parts, in the order they are added (contracts/home-ui.md). */
export const HOME_PARTS = [
  'island',
  'house',
  'garage',
  'garage-door',
  'stables',
  'stable-doors',
  'chimney-smoke',
  'windows',
  'tree',
  'tree-lights',
  'elves',
] as const;

/** Self-glow, as a fraction of each colour, so the home reads on the dark night globe. */
const SELF_GLOW = 0.35;

const COLOUR = {
  snow: 0xf4f8ff,
  rock: 0x5d6678,
  rockLight: 0x7d889c,
  ice: 0xbfe6ff,
  logs: 0x9c5b34,
  wood: 0x7a4a2c,
  roof: 0xa3242f,
  door: 0x1f6b3a,
  garageDoor: 0xb3121f,
  brick: 0x8e3b2e,
  window: 0xffd27a,
  pine: 0x1d6b3a,
  trunk: 0x5a3a22,
  gold: 0xffc94a,
  smoke: 0xdfe6ee,
  tunic: 0x2e8b3a,
  hat: 0xd0152b,
  skin: 0xf1c7a1,
} as const;

const BULB_COLOURS = [0xff3b3b, 0xffd23f, 0x4fa3ff, 0x7dff6b, 0xffffff] as const;
const BULBS = 14;

/** What the layer needs from a built home (Santa's here, Ježíšek's in stableModel.ts). */
export interface BuiltHomeModel {
  root: Group;
  parts: string[];
  /** 0 closed .. 1 open. */
  setDoors(open: number): void;
  /** Ambient life at real time `tS`; still under reduced motion or low quality. */
  animate(tS: number, still: boolean): void;
  dispose(): void;
}

/** Shared building blocks: materials, merged static parts, disposal. */
export function createKit(selfGlow: number) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const standard = new Map<number, MeshStandardMaterial>();
  const material = (colour: number) => {
    let found = standard.get(colour);
    if (!found) {
      // Double-sided: thin walls and open sheds are seen from both sides.
      found = new MeshStandardMaterial({ color: colour, roughness: 0.8, side: DoubleSide });
      found.emissive.copy(found.color).multiplyScalar(selfGlow);
      standard.set(colour, found);
      materials.add(found);
    }
    return found;
  };
  const glowing = (colour: number, opacity = 1, additive = false) => {
    const m = new MeshBasicMaterial({
      color: colour,
      toneMapped: false,
      transparent: opacity < 1 || additive,
      opacity,
      blending: additive ? AdditiveBlending : NormalBlending,
      depthWrite: !additive,
    });
    materials.add(m);
    return m;
  };
  const keep = <T extends BufferGeometry>(geometry: T): T => {
    geometries.add(geometry);
    return geometry;
  };

  /** A named part whose static pieces are merged per colour when `done` is called. */
  const part = (name: string) => {
    const group = new Group();
    group.name = name;
    const buckets = new Map<number, BufferGeometry[]>();
    const add = (geometry: BufferGeometry, colour: number, x = 0, y = 0, z = 0, yaw = 0): void => {
      if (yaw !== 0) geometry.rotateY(yaw);
      geometry.translate(x, y, z);
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (flat !== geometry) geometry.dispose();
      flat.deleteAttribute('uv');
      const list = buckets.get(colour) ?? [];
      list.push(flat);
      buckets.set(colour, list);
    };
    const done = () => {
      for (const [colour, list] of buckets) {
        const merged = mergeGeometries(list);
        for (const g of list) g.dispose();
        group.add(new Mesh(keep(merged), material(colour)));
      }
      buckets.clear();
      return group;
    };
    return { group, add, done };
  };

  return {
    material,
    glowing,
    keep,
    part,
    dispose: () => {
      for (const geometry of geometries) geometry.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/** A gable roof: a triangular prism along z, base `width` wide, `height` high, `depth` long. */
export function gable(width: number, height: number, depth: number): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

/** The island's rocky (or cloudy) underside, built from the profile the choreography avoids. */
export function undersideGeometry(island: Island, roughness: number, steps = 14): BufferGeometry {
  const points: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = island.bottom + ((island.top - RIM - island.bottom) * i) / steps;
    points.push(new Vector2(undersideRadius(island, y) * (i === 0 ? 0 : 1), y));
  }
  const lathe = new LatheGeometry(points, 40);
  // Lumpy, deterministic: inward only, so it stays inside the tested profile.
  const position = lathe.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const a = Math.atan2(z, x);
    const dent = 1 - roughness * (0.5 + 0.5 * Math.sin(a * 7 + y * 23) * Math.cos(a * 3 - y * 11));
    position.setXYZ(i, x * dent, y, z * dent);
  }
  lathe.computeVertexNormals();
  lathe.translate(island.centre[0], 0, island.centre[2]);
  return lathe;
}

export function buildHome(layout: SantaHomeLayout): BuiltHomeModel {
  const kit = createKit(SELF_GLOW);
  const { island } = layout;
  const top = island.top;
  const [cx, , cz] = island.centre;

  // Island: snow cap, rocky underside, icicles round the rim, a few floating rocks.
  const islandPart = kit.part('island');
  islandPart.add(
    new CylinderGeometry(island.radius, island.radius, RIM, 48),
    COLOUR.snow,
    cx,
    top - RIM / 2,
    cz,
  );
  islandPart.add(undersideGeometry(island, 0.12), COLOUR.rock);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 2 * Math.PI + 0.2;
    const length = 0.05 + 0.04 * ((i * 7) % 3);
    const icicle = new ConeGeometry(0.018, length, 6);
    icicle.rotateX(Math.PI);
    const r = island.radius * 0.97;
    islandPart.add(
      icicle,
      COLOUR.ice,
      cx + r * Math.sin(a),
      top - RIM - length / 2,
      cz + r * Math.cos(a),
    );
  }
  for (const [x, y, z, s] of [
    [cx + 1.1, top - 0.45, cz + 0.6, 0.09],
    [cx - 1.25, top - 0.35, cz - 0.3, 0.07],
    [cx + 0.3, top - 0.6, cz - 1.25, 0.06],
  ] as const) {
    islandPart.add(new DodecahedronGeometry(s, 0), COLOUR.rockLight, x, y, z);
  }
  for (const [x, z, s] of [
    [-1.05, -1.95, 0.16],
    [0.95, -2.5, 0.12],
    [-0.2, -1.7, 0.1],
  ] as const) {
    const drift = new SphereGeometry(s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    drift.scale(1.4, 0.35, 1);
    islandPart.add(drift, COLOUR.snow, x, top, z);
  }

  /** Walls and a snowy gable roof over a footprint; the front (+Z) left open. */
  const shed = (
    target: ReturnType<typeof kit.part>,
    f: Footprint,
    wall: number,
    colour: number,
    openFront: boolean,
  ) => {
    const [x, y, z] = f.centre;
    const [w, h, d] = f.size;
    const t = 0.02;
    target.add(new BoxGeometry(t, wall, d), colour, x + w / 2 - t / 2, y + wall / 2, z);
    target.add(new BoxGeometry(t, wall, d), colour, x - w / 2 + t / 2, y + wall / 2, z);
    target.add(new BoxGeometry(w, wall, t), colour, x, y + wall / 2, z - d / 2 + t / 2);
    if (!openFront)
      target.add(new BoxGeometry(w, wall, t), colour, x, y + wall / 2, z + d / 2 - t / 2);
    // A red roof under a thick layer of snow, the red showing at the eaves and gable ends.
    target.add(gable(w + 0.1, h - wall, d + 0.1), COLOUR.roof, x, y + wall, z);
    target.add(gable(w + 0.05, h - wall + 0.01, d + 0.05), COLOUR.snow, x, y + wall + 0.012, z);
  };

  // House: log walls, door with a wreath, warm windows, chimney.
  const housePart = kit.part('house');
  const house = layout.house;
  const [hx, , hz] = house.centre;
  const houseWall = 0.34;
  shed(housePart, house, houseWall, COLOUR.logs, false);
  for (let row = 1; row < 6; row++) {
    const y = top + (houseWall * row) / 6;
    housePart.add(
      new BoxGeometry(house.size[0] + 0.012, 0.006, 0.006),
      COLOUR.wood,
      hx,
      y,
      hz + house.size[2] / 2 + 0.002,
    );
  }
  const front = hz + house.size[2] / 2 + 0.006;
  housePart.add(new BoxGeometry(0.1, 0.18, 0.012), COLOUR.door, hx, top + 0.09, front);
  const wreath = new TorusGeometry(0.025, 0.008, 8, 16);
  housePart.add(wreath, COLOUR.pine, hx, top + 0.14, front + 0.008);
  const [chx, chy, chz] = layout.chimneyTop;
  housePart.add(new BoxGeometry(0.07, 0.22, 0.07), COLOUR.brick, chx, chy - 0.11, chz);
  housePart.add(new BoxGeometry(0.085, 0.02, 0.085), COLOUR.snow, chx, chy, chz);

  const windowsPart = kit.part('windows');
  const windowGlow = kit.glowing(COLOUR.window);
  const windowGeometries: BufferGeometry[] = [];
  const pane = (x: number, y: number, z: number, yaw: number) => {
    const g = new BoxGeometry(0.1, 0.085, 0.008);
    g.rotateY(yaw);
    g.translate(x, y, z);
    windowGeometries.push(g.toNonIndexed());
    g.dispose();
  };
  pane(hx - 0.18, top + 0.19, front, 0);
  pane(hx + 0.18, top + 0.19, front, 0);
  pane(hx + house.size[0] / 2 + 0.006, top + 0.19, hz, Math.PI / 2);
  pane(hx - house.size[0] / 2 - 0.006, top + 0.19, hz, Math.PI / 2);
  const windows = new Mesh(kit.keep(mergeGeometries(windowGeometries)), windowGlow);
  for (const g of windowGeometries) g.dispose();
  windowsPart.group.add(windows);
  // A soft light pool on the snow in front of the house.
  const pool = new Mesh(
    kit.keep(new CylinderGeometry(0.3, 0.3, 0.004, 24)),
    kit.glowing(COLOUR.window, 0.16, true),
  );
  pool.position.set(hx, top + 0.004, front + 0.22);
  windowsPart.group.add(pool);

  // Garage, with a roll-up door.
  const garagePart = kit.part('garage');
  const garage = layout.garage;
  const garageWall = 0.24;
  shed(garagePart, garage, garageWall, COLOUR.wood, true);
  const garageDoorPart = kit.part('garage-door');
  const doorHeight = garageWall - 0.01;
  const doorGeometry = kit.keep(new BoxGeometry(garage.size[0] - 0.04, doorHeight, 0.012));
  doorGeometry.translate(0, -doorHeight / 2, 0);
  const garageDoor = new Mesh(doorGeometry, kit.material(COLOUR.garageDoor));
  // Hung from the lintel: it rolls up by shrinking towards it.
  garageDoor.position.set(
    garage.centre[0],
    top + garageWall,
    garage.centre[2] + garage.size[2] / 2,
  );
  garageDoorPart.group.add(garageDoor);

  // Stables: walls, stall partitions, roof, and half doors on hinges.
  const stablesPart = kit.part('stables');
  const stables = layout.stables;
  const stableWall = 0.2;
  shed(stablesPart, stables, stableWall, COLOUR.wood, true);
  const stallWidth = stables.size[0] / layout.stalls.length;
  const left = stables.centre[0] - stables.size[0] / 2;
  for (let i = 1; i < layout.stalls.length; i++) {
    stablesPart.add(
      new BoxGeometry(0.008, 0.12, stables.size[2] * 0.7),
      COLOUR.wood,
      left + i * stallWidth,
      top + 0.06,
      stables.centre[2] - stables.size[2] * 0.15,
    );
  }
  const stableDoorsPart = kit.part('stable-doors');
  const halfDoor = kit.keep(new BoxGeometry(stallWidth - 0.01, 0.075, 0.008));
  // Hinged on its +X edge.
  halfDoor.translate(-(stallWidth - 0.01) / 2, 0, 0);
  const stableDoors = new InstancedMesh(halfDoor, kit.material(COLOUR.wood), layout.stalls.length);
  stableDoorsPart.group.add(stableDoors);
  const stableFront = stables.centre[2] + stables.size[2] / 2;
  const hinge = new Matrix4();
  const swing = new Matrix4();

  // Tree, star and twinkling lights.
  const treePart = kit.part('tree');
  const [tx, , tz] = layout.tree.centre;
  const treeHeight = layout.tree.size[1];
  treePart.add(new CylinderGeometry(0.018, 0.022, 0.06, 8), COLOUR.trunk, tx, top + 0.03, tz);
  for (const [r, h, y] of [
    [0.1, 0.18, 0.12],
    [0.08, 0.15, 0.22],
    [0.055, 0.12, 0.31],
  ] as const) {
    treePart.add(new ConeGeometry(r, h, 10), COLOUR.pine, tx, top + y, tz);
  }
  treePart.add(new DodecahedronGeometry(0.024, 0), COLOUR.gold, tx, top + treeHeight - 0.02, tz);
  const lightsPart = kit.part('tree-lights');
  const bulbMaterial = kit.glowing(0xffffff);
  const bulbs = new InstancedMesh(kit.keep(new SphereGeometry(0.009, 8, 6)), bulbMaterial, BULBS);
  const place = new Matrix4();
  const bulbColours = Array.from(
    { length: BULBS },
    (_, i) => new Color(BULB_COLOURS[i % BULB_COLOURS.length]),
  );
  for (let i = 0; i < BULBS; i++) {
    const f = i / BULBS;
    const y = 0.07 + f * 0.27;
    const r = 0.1 * (1 - f * 0.75) + 0.004;
    const a = i * 2.4;
    place.makeTranslation(tx + r * Math.sin(a), top + y, tz + r * Math.cos(a));
    bulbs.setMatrixAt(i, place);
    bulbs.setColorAt(i, bulbColours[i] as Color);
  }
  lightsPart.group.add(bulbs);

  // Smoke puffs, each with its own fading material.
  const smokePart = kit.part('chimney-smoke');
  const puffGeometry = kit.keep(new SphereGeometry(0.03, 12, 8));
  const puffs = Array.from({ length: SMOKE_PUFFS }, () => {
    const puffMaterial = kit.glowing(COLOUR.smoke, 0.4);
    const puff = new Mesh(puffGeometry, puffMaterial);
    smokePart.group.add(puff);
    return { puff, puffMaterial };
  });

  // Three elves: green tunic and red pointed hat.
  const elvesPart = kit.part('elves');
  const elves = layout.elfLoops.map((_, i) => {
    const elf = kit.part(`elf-${String(i)}`);
    // Legs in the tunic's green, so an elf is three draw calls.
    elf.add(new CylinderGeometry(0.006, 0.006, 0.014, 6), COLOUR.tunic, 0.006, 0.007, 0);
    elf.add(new CylinderGeometry(0.006, 0.006, 0.014, 6), COLOUR.tunic, -0.006, 0.007, 0);
    elf.add(new ConeGeometry(0.02, 0.04, 10), COLOUR.tunic, 0, 0.034, 0);
    elf.add(new SphereGeometry(0.012, 10, 8), COLOUR.skin, 0, 0.062, 0);
    const hat = new ConeGeometry(0.012, 0.03, 10);
    hat.rotateX(-0.35);
    elf.add(hat, COLOUR.hat, 0, 0.082, -0.004);
    const group = elf.done();
    elvesPart.group.add(group);
    return group;
  });

  const root = new Group();
  root.add(
    islandPart.done(),
    housePart.done(),
    garagePart.done(),
    garageDoorPart.done(),
    stablesPart.done(),
    stableDoorsPart.done(),
    smokePart.done(),
    windowsPart.done(),
    treePart.done(),
    lightsPart.done(),
    elvesPart.done(),
  );
  const sky = new HemisphereLight(0xffffff, 0x334466, 2.2);
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(0.6, 1, 0.8);
  root.add(sky, key);
  root.traverse((object: Object3D) => {
    object.frustumCulled = false;
  });

  const setDoors = (open: number) => {
    garageDoor.scale.y = 1 - 0.92 * open;
    for (let i = 0; i < layout.stalls.length; i++) {
      const x = left + (i + 1) * stallWidth - 0.005;
      hinge.makeTranslation(x, top + 0.0375 + 0.01, stableFront);
      swing.makeRotationY(-open * 1.75);
      stableDoors.setMatrixAt(i, hinge.multiply(swing));
    }
    stableDoors.instanceMatrix.needsUpdate = true;
  };
  setDoors(0);

  const lit = new Color();
  const animate = (tS: number, still: boolean) => {
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const { rise, scale, opacity } = smokePuff(tS, i, still);
      const entry = puffs[i];
      if (!entry) continue;
      entry.puff.position.set(chx + rise * 0.06, chy + 0.02 + rise * 0.38, chz - rise * 0.05);
      entry.puff.scale.setScalar(scale);
      entry.puffMaterial.opacity = opacity;
    }
    for (let i = 0; i < BULBS; i++) {
      lit.copy(bulbColours[i] as Color).multiplyScalar(bulbGlow(tS, i, still));
      bulbs.setColorAt(i, lit);
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    elves.forEach((elf, i) => {
      const pose = elfPose(tS, i, layout, still);
      elf.position.set(...pose.position);
      elf.rotation.y = pose.yawRad;
    });
  };
  animate(0, true);

  return {
    root,
    parts: [...HOME_PARTS],
    setDoors,
    animate,
    dispose: kit.dispose,
  };
}
