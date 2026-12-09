// Ježíšek's floating home (specs/014 US4, research R5): a soft cloud island above Bethlehem with a
// small open-fronted wooden stable under a thatched roof, a manger with straw, a warm lantern glow
// and the Star of Bethlehem shining above. Gentle and respectful, in the toy-like style of
// jezisekModel.ts (specs/012 FR-010); built from shapes, no downloads (FR-016).
import {
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  Shape,
  SphereGeometry,
  ConeGeometry,
  type MeshBasicMaterial,
  type Object3D,
} from 'three';
import { RIM, type JezisekHomeLayout } from '../home/homeLayout.ts';
import { createKit, gable, undersideGeometry, type BuiltHomeModel } from './homeModel.ts';

/** The named parts (contracts/home-ui.md). */
export const STABLE_PARTS = ['cloud-island', 'stable', 'manger-glow', 'star'] as const;

const SELF_GLOW = 0.45;

const COLOUR = {
  cloud: 0xf4f6fb,
  cloudShade: 0xdde3f0,
  wood: 0x8a5a3b,
  thatch: 0xc9a35a,
  straw: 0xe6c66a,
  lantern: 0x3a2a1a,
  flame: 0xffd27a,
  glow: 0xffe7a6,
  star: 0xfff1b8,
} as const;

function starGeometry(outer: number, inner: number, points: number, depth: number) {
  const shape = new Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2;
    const x = r * Math.sin(a);
    const y = r * Math.cos(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth / 2,
    bevelSize: depth / 2,
    bevelSegments: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

export function buildStable(layout: JezisekHomeLayout): BuiltHomeModel {
  const kit = createKit(SELF_GLOW);
  const { island, stable } = layout;
  const top = island.top;
  const [cx, , cz] = island.centre;

  // A cloud: a soft top, a gently narrowing underside and round puffs about its rim.
  const cloudPart = kit.part('cloud-island');
  cloudPart.add(
    new CylinderGeometry(island.radius, island.radius, RIM, 40),
    COLOUR.cloud,
    cx,
    top - RIM / 2,
    cz,
  );
  cloudPart.add(undersideGeometry(island, 0.06), COLOUR.cloudShade);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = island.radius * (0.92 + 0.06 * Math.sin(i * 2.3));
    const size = 0.11 + 0.04 * Math.sin(i * 1.7);
    const puff = new SphereGeometry(size, 14, 10);
    puff.scale(1, 0.7, 1);
    cloudPart.add(puff, COLOUR.cloud, cx + r * Math.sin(a), top - 0.06, cz + r * Math.cos(a));
  }

  // The stable: four posts, a back wall, low side walls, a thatched roof, a manger with straw.
  const stablePart = kit.part('stable');
  const [sx, , sz] = stable.centre;
  const [w, h, d] = stable.size;
  const wall = 0.56;
  for (const [px, pz] of [
    [w / 2 - 0.02, d / 2 - 0.02],
    [-w / 2 + 0.02, d / 2 - 0.02],
    [w / 2 - 0.02, -d / 2 + 0.02],
    [-w / 2 + 0.02, -d / 2 + 0.02],
  ] as const) {
    stablePart.add(
      new BoxGeometry(0.035, wall, 0.035),
      COLOUR.wood,
      sx + px,
      top + wall / 2,
      sz + pz,
    );
  }
  stablePart.add(
    new BoxGeometry(w, wall, 0.02),
    COLOUR.wood,
    sx,
    top + wall / 2,
    sz - d / 2 + 0.01,
  );
  for (const side of [1, -1]) {
    stablePart.add(
      new BoxGeometry(0.02, wall * 0.6, d * 0.7),
      COLOUR.wood,
      sx + side * (w / 2 - 0.01),
      top + wall * 0.3,
      sz - d * 0.15,
    );
  }
  stablePart.add(gable(w + 0.12, h - wall, d + 0.12), COLOUR.thatch, sx, top + wall, sz);
  stablePart.add(new BoxGeometry(0.2, 0.06, 0.1), COLOUR.wood, sx, top + 0.05, sz - 0.12);
  stablePart.add(new BoxGeometry(0.18, 0.02, 0.08), COLOUR.straw, sx, top + 0.085, sz - 0.12);
  for (const [x, z] of [
    [0.3, -0.05],
    [-0.28, 0.1],
    [0.18, 0.18],
  ] as const) {
    const heap = new SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    heap.scale(1.3, 0.4, 1);
    stablePart.add(heap, COLOUR.straw, sx + x, top, sz + z);
  }
  // A lantern hanging at the front.
  const lanternX = sx + w / 2 - 0.08;
  const lanternY = top + wall - 0.08;
  const lanternZ = sz + d / 2 - 0.03;
  stablePart.add(new BoxGeometry(0.035, 0.05, 0.035), COLOUR.lantern, lanternX, lanternY, lanternZ);

  // Warm light: the lantern flame and soft nested haze filling the stable.
  const glowPart = kit.part('manger-glow');
  const flame = new Mesh(kit.keep(new SphereGeometry(0.014, 10, 8)), kit.glowing(COLOUR.flame));
  flame.position.set(lanternX, lanternY, lanternZ + 0.02);
  glowPart.group.add(flame);
  // A soft haze round the lantern, clear of the floor and walls (no hard edges where it cuts them).
  const haze: MeshBasicMaterial[] = [];
  for (let layer = 0; layer < 4; layer++) {
    const material = kit.glowing(COLOUR.glow, 0.08, true);
    haze.push(material);
    const sphere = new Mesh(kit.keep(new SphereGeometry(0.03 + layer * 0.02, 16, 10)), material);
    sphere.position.copy(flame.position);
    glowPart.group.add(sphere);
  }

  // The Star of Bethlehem: an eight-pointed star with a halo and a faint beam to the stable.
  const starPart = kit.part('star');
  const [stx, sty, stz] = layout.star;
  const star = new Mesh(kit.keep(starGeometry(0.09, 0.03, 8, 0.02)), kit.glowing(COLOUR.star));
  star.position.set(stx, sty, stz);
  starPart.group.add(star);
  const halo: Mesh[] = [];
  for (let layer = 0; layer < 5; layer++) {
    const ring = new Mesh(
      kit.keep(new SphereGeometry(0.06 + layer * 0.05, 20, 12)),
      kit.glowing(COLOUR.star, 0.06, true),
    );
    ring.position.copy(star.position);
    starPart.group.add(ring);
    halo.push(ring);
  }
  const beamLength = sty - (top + h);
  const beam = new Mesh(
    kit.keep(new ConeGeometry(0.12, beamLength, 20, 1, true)),
    kit.glowing(COLOUR.star, 0.07, true),
  );
  beam.position.set(stx, top + h + beamLength / 2, stz);
  starPart.group.add(beam);

  const root = new Group();
  root.add(cloudPart.done(), stablePart.done(), glowPart.done(), starPart.done());
  const sky = new HemisphereLight(0xffffff, 0x445577, 2.2);
  const key = new DirectionalLight(0xfff2d6, 1.5);
  key.position.set(0.4, 1, 1);
  root.add(sky, key);
  root.traverse((object: Object3D) => {
    object.frustumCulled = false;
  });

  return {
    root,
    parts: [...STABLE_PARTS],
    setDoors() {
      // The stable has an open front: no doors.
    },
    animate(tS, still) {
      const pulse = still ? 0 : Math.sin(tS * 1.3);
      star.rotation.z = still ? 0 : tS * 0.15;
      halo.forEach((ring, i) => ring.scale.setScalar(1 + 0.06 * pulse * (i + 1) * 0.3));
      const flicker = still ? 0 : 0.012 * Math.sin(tS * 7.1) * Math.sin(tS * 3.3);
      for (const material of haze) material.opacity = 0.08 + flicker;
    },
    dispose: kit.dispose,
  };
}
