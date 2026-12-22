// The 3D sleigh team as a MapLibre custom layer drawn with three.js in MapLibre's own WebGL
// context (research R1, R2). Loaded lazily the first time the 3D view is shown. All decisions
// (placement, size, layout, animation) come from the tested pure modules; this file only wires
// them to three.js and MapLibre, so it is not unit-tested (Constitution III: third-party drawing).
import {
  AdditiveBlending,
  AnimationMixer,
  BufferGeometry,
  Camera,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  BoxGeometry,
  BufferAttribute,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Object3D,
  Quaternion,
  Scene,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type AnimationClip,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MaplibreMap,
} from 'maplibre-gl';
import type { Bringer, JourneyState } from '@santa/core';
import type { Quality } from '../quality.ts';
import { animationFrame } from './animation.ts';
import {
  createGiftPool,
  createPose,
  emissionRate,
  giftPoseInto,
  MAX_GIFTS,
  MAX_GIFTS_LOW,
  mulberry32,
  releasesBetween,
  spawnGift,
  type GiftSpec,
} from './gifts.ts';
import { giftColourIndex, giftColours } from '../giftMarkers.ts';
import { teamLayout, type Placement } from './layout.ts';
import { buildSleigh } from './sleighModel.ts';
import { buildJezisek, type BuiltJezisek } from './jezisekModel.ts';
import { jezisekPose } from './jezisekAnimation.ts';
import { createGiftPlacer, giftSizePx, type GiftFrame } from './visitedGifts.ts';
import {
  bankRollRad,
  blendMatrices,
  globeModelMatrix,
  isAboveHorizon,
  mercatorModelMatrix,
  mercatorX,
  multiply,
  surfaceFrame,
  transformPoint,
  type Mat4,
} from './placement.ts';
import {
  homeSizePx,
  pxToGlobeUnits,
  pxToMercatorUnits,
  sizePx,
  TEAM_ALTITUDE as ALTITUDE,
} from './size.ts';
import { closeUpSizePx, type CloseUpView } from '../closeUpScene.ts';
import reindeerUrl from './assets/reindeer.glb?url';
import {
  ANGEL_FLIGHT,
  choreography,
  headingToYawRad,
  type HomePose,
} from '../home/choreography.ts';
import { idleSway } from '../home/homeAnimation.ts';
import type { HomeFrame, HomeFrameInfo } from '../home/homeFrame.ts';
import { homeLayout, type HomeLayout } from '../home/homeLayout.ts';
import { homePhase, type HomePhase } from '../home/homePhase.ts';
import { buildHome, type BuiltHomeModel } from './homeModel.ts';
import { createRefreshmentScene, type RefreshmentFrame } from './refreshmentScene.ts';
import { createEncounterScene, type EncounterFrame, type Herd } from './encounterScene.ts';
import { buildStable } from './stableModel.ts';
import { daylightAt, sunPosition } from '@santa/core';
import { daylightBucket } from '../daynight/tick.ts';
import { modelLighting, type LitKind } from '../daynight/modelLighting.ts';

export const SLEIGH_LAYER_ID = 'santa-model';

/** Gallop phase offset between rows, in seconds, so the team does not move in lockstep. */
const ROW_PHASE_S = 0.17;
const NOSE_RED = 0xff2a1a;
/** Nose radius in reindeer source units. */
const NOSE_RADIUS = 0.28;
/**
 * The CC0 stag's coat is a dark forest brown that disappears on the night globe: recoloured by
 * material name to a lighter reindeer palette (assets.md "changes").
 */
const REINDEER_COLOURS: Readonly<Record<string, number>> = {
  Material: 0xa8743f, // coat
  'Material.003': 0xeadcc0, // belly and muzzle
  'Material.010': 0x6e4a2c, // darker patches
  'Material.001': 0xe8d7b0, // antlers
};
/** Self-glow, as a fraction of each colour, so the team reads on the dark night globe. */
const SELF_GLOW = 0.35;
/** Gallop speed while the reindeer walk in and out of the stables (specs/014 research R6). */
const WALK_SPEED = 0.4;
/** Angel wings folded down while resting at the stable (specs/014). */
const FOLDED_WING_RAD = -0.8;
const ANGEL_NAMES = ['angel-left', 'angel-right'] as const;
const TEAM_LAYOUT = teamLayout();
const HOME_LAYOUTS: Record<Bringer, HomeLayout> = {
  santa: homeLayout('santa'),
  jezisek: homeLayout('jezisek'),
};
const AWAY_PHASE: HomePhase = { kind: 'away', progress: 0 };
const NO_SWAY = { yawRad: 0, nodRad: 0 };
/** Delivered 3D gifts keep 55% of their colour at full night (specs/015 FR-015). */
const GIFT_NIGHT_FLOOR = 0.55;
/**
 * Where a home-frame point stands on the ground, as [lng, lat] (the follow camera's target while
 * the team is at home, specs/014).
 */
function groundPoint(
  home: HomeFrame,
  homeLength: number,
  point: readonly number[],
  zoom: number,
  centerLat: number,
): [number, number] {
  const scale = pxToGlobeUnits(homeLength, zoom, centerLat);
  const model = globeModelMatrix(home.lng, home.lat, home.headingDeg, scale, 0);
  const [x, y, z] = transformPoint(model, [point[0] ?? 0, 0, point[2] ?? 0]);
  const r = Math.hypot(x, y, z);
  return [(Math.atan2(x, z) * 180) / Math.PI, (Math.asin(y / r) * 180) / Math.PI];
}

/**
 * How far behind the team (team lengths, -Z) the follow camera looks while it is at home: the
 * island is raised, and tilted views show raised things higher up the screen.
 */
const HOME_AIM_BACK: Record<HomeLayout['kind'], number> = { santa: 1.6, jezisek: 1.0 };
/** The aim moves behind the team only as the home grows on screen (team length in px). */
const AIM_FROM_PX = 30;
const AIM_FULL_PX = 120;

/** Where the follow camera looks at home, and the bearing that faces the home's front. */
function homeView(
  kind: HomeLayout['kind'],
  home: HomeFrame,
  homeLength: number,
  pose: HomePose,
  zoom: number,
  centerLat: number,
) {
  const [x, , z] = pose.carrier.position;
  // Blends to the team itself through the glide, so following is seamless at departure; and only
  // when the home is big on screen (zoomed out, the offset would swing the view across the map).
  const big = Math.min(1, Math.max(0, (homeLength - AIM_FROM_PX) / (AIM_FULL_PX - AIM_FROM_PX)));
  const aimZ = z - HOME_AIM_BACK[kind] * (1 - pose.flight) * big;
  const aim = groundPoint(home, homeLength, [x, 0, aimZ], zoom, centerLat);
  const beyond = groundPoint(home, homeLength, [x, 0, aimZ - 1], zoom, centerLat);
  return { key: kind, center: aim, bearing: initialBearing(aim, beyond) };
}

/** Compass bearing from one [lng, lat] to another, degrees. */
function initialBearing(from: [number, number], to: [number, number]): number {
  const rad = Math.PI / 180;
  const [l1, p1] = [from[0] * rad, from[1] * rad];
  const [l2, p2] = [to[0] * rad, to[1] * rad];
  const y = Math.sin(l2 - l1) * Math.cos(p2);
  const xx = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return (Math.atan2(y, xx) / rad + 360) % 360;
}

/** Whether a stand is the one the team is at: within about half a degree. */
function isBeside(stand: { lng: number; lat: number }, team: { lng: number; lat: number }) {
  const a = surfaceFrame(stand.lng, stand.lat).up;
  const b = surfaceFrame(team.lng, team.lat).up;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01;
}

/** The carrier's resting place: Santa's team lined up on the yard, Ježíšek in the stable. */
const restOf = (layout: HomeLayout) =>
  layout.kind === 'santa' ? layout.yard.position : layout.figureRest.position;
const nearly = (a: readonly number[], b: readonly number[]) =>
  Math.abs((a[0] ?? 0) - (b[0] ?? 0)) < 1e-6 &&
  Math.abs((a[1] ?? 0) - (b[1] ?? 0)) < 1e-6 &&
  Math.abs((a[2] ?? 0) - (b[2] ?? 0)) < 1e-6;

export interface SleighFrameInfo {
  /** The model was drawn this frame. */
  shown: boolean;
  animated: boolean;
  placement?: {
    lng: number;
    lat: number;
    headingDeg: number;
    /** Lean drawn this frame, degrees, positive = right (specs/006). */
    bankDeg: number;
    sizePx: number;
    /** How far a close-up enlarges the team, 0..1 (specs/025). */
    closeUp: number;
    pose: number;
  };
  /** Falling gifts (specs/007), reported while the team is drawn. */
  gifts?: { active: number; released: number };
  /** 3D gifts on visited cities drawn this frame (specs/011 US1). */
  visitedGifts: number;
  /** The home, once a home is known (specs/014). */
  home?: HomeFrameInfo;
  /** Sunlight on the team and the home this frame (specs/015 FR-011), for tests. */
  lighting?: FrameLighting;
  /** Refreshments drawn this frame (specs/016 contracts/refreshments.md). */
  refreshment?: RefreshmentFrame & { stands: number };
  /** The funny encounter drawn this frame (specs/024 contracts/encounters.md). */
  encounter?: EncounterFrame;
}

export interface FrameLighting {
  team?: { keyIntensity: number; skyIntensity: number };
  home?: { keyIntensity: number; skyIntensity: number };
}

export interface SleighLayerOptions {
  /** False while the 2D view is shown: the model is a 3D-view feature only (FR-005). */
  isEnabled: () => boolean;
  getState: () => JourneyState | null;
  /** The instant of `getState()` (UTC ms): gifts are released on a grid of journey time. */
  getNowUtc: () => number | null;
  isReducedMotion: () => boolean;
  getQuality: () => Quality;
  onLoaded: () => void;
  /** Called at most once; the layer draws nothing afterwards. */
  onFailed: (error: unknown) => void;
  onFrame?: (info: SleighFrameInfo) => void;
  /** Route stops, in order: each visited one gets a 3D gift (specs/011 FR-002). */
  stops: readonly { lng: number; lat: number }[];
  /** Number of stops visited (the first `n` of `stops`). */
  getVisitedCount: () => number;
  /** Gifts popping right now (specs/011 FR-005). */
  getPops: () => readonly { stopIndex: number; scale: number }[];
  /** The built sleigh's part names, once loaded (specs/011 contracts); again on a switch. */
  onParts?: (names: string[]) => void;
  /** Who is drawn: Santa's team or Ježíšek with his angels (specs/012); default Santa. */
  getBringer?: () => Bringer;
  /** The chosen gift-bringer's home point and departure heading (specs/014); null: no home. */
  getHome?: () => HomeFrame | null;
  /** The built home's part names (specs/014 contracts/home-ui.md), when built or switched. */
  onHomeParts?: (names: string[]) => void;
  /** The follow camera's close-up in progress: the team is drawn larger (specs/025). */
  getCloseUp?: () => CloseUpView | null;
  /** The pit-stop stands of the gift-bringer shown (specs/016 FR-010, FR-011). */
  getStands?: () => readonly { lng: number; lat: number; headingDeg: number; used: boolean }[];
}

export type SleighLayer = CustomLayerInterface;

interface Team {
  root: Group;
  mixers: { mixer: AnimationMixer; phase: number }[];
  noseHalo: MeshBasicMaterial;
  parts: string[];
  /** The sleigh, pivoting about its own centre (specs/014: it rolls in and out of the garage). */
  sleigh: Group;
  /** The reindeer by `teamLayout().reindeer` index. */
  deer: Object3D[];
  /** Hidden while the team is not harnessed together (specs/014). */
  reins: Object3D | undefined;
  /** The loaded reindeer, for the parallel world's Santa (specs/025). */
  herd: Herd;
}

function place(object: Object3D, placement: Placement) {
  object.position.set(...placement.position);
  object.scale.setScalar(placement.scale);
  object.rotation.set(0, placement.yawRad, 0);
}

function recolour(object: Object3D, colours: Readonly<Record<string, number>>) {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const materials: unknown[] = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      const colour = colours[material.name];
      if (colour !== undefined) material.color.set(colour);
      material.emissive.copy(material.color).multiplyScalar(SELF_GLOW);
      if (material.map) material.emissiveMap = material.map;
    }
  });
}

/** Free a team's GPU resources (geometries, skeleton bone textures, materials, textures). */
function disposeTeam(root: Object3D) {
  root.traverse((child) => {
    if (child instanceof SkinnedMesh) child.skeleton.dispose();
    if (!(child instanceof Mesh)) return;
    (child.geometry as BufferGeometry).dispose();
    const materials: unknown[] = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial) {
        material.map?.dispose();
        material.emissiveMap?.dispose();
      }
      if (material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial) {
        material.dispose();
      }
    }
  });
}

/** Never let three.js cull by its own bounds: they do not follow skinning or our camera. */
function noCulling(object: Object3D) {
  object.traverse((child) => {
    child.frustumCulled = false;
  });
}

async function loadTeam(): Promise<Team> {
  const loader = new GLTFLoader();
  const reindeer = await loader.loadAsync(reindeerUrl);
  const layout = teamLayout();
  const root = new Group();

  recolour(reindeer.scene, REINDEER_COLOURS);
  // The sleigh, seated Santa, reins and sack are built, not downloaded (specs/011 US2).
  const sleigh = buildSleigh(layout);
  // A pivot at the sleigh's centre, so it can roll and turn on its own at home (specs/014).
  const sleighPivot = new Group();
  sleighPivot.position.set(...layout.sleigh.position);
  sleigh.root.position.set(
    -layout.sleigh.position[0],
    -layout.sleigh.position[1],
    -layout.sleigh.position[2],
  );
  sleighPivot.add(sleigh.root);
  root.add(sleighPivot);

  const gallop: AnimationClip | undefined =
    reindeer.animations.find((clip) => clip.name === 'Gallop') ?? reindeer.animations[0];
  const mixers: Team['mixers'] = [];
  let noseHalo = new MeshBasicMaterial();
  const herd: Object3D[] = [];

  layout.reindeer.forEach((placement, index) => {
    const deer = cloneSkinned(reindeer.scene);
    place(deer, placement);
    root.add(deer);
    herd.push(deer);
    if (gallop) {
      const mixer = new AnimationMixer(deer);
      mixer.clipAction(gallop).play();
      // Rudolph first, then the pairs from the front: pairs share a phase.
      mixers.push({ mixer, phase: Math.ceil(index / 2) * ROW_PHASE_S });
    }
    if (index === 0) noseHalo = addNose(deer, layout.noseOffset);
  });

  noCulling(root);
  return {
    root,
    mixers,
    noseHalo,
    // disposeTeam frees the built sleigh's geometries and materials with the rest.
    parts: sleigh.root.children.map((child) => child.name),
    sleigh: sleighPivot,
    deer: herd,
    reins: sleigh.root.getObjectByName('reins'),
    herd: { source: reindeer.scene, gallop },
  };
}

/**
 * Rudolph's glowing nose (FR-002): an unlit red sphere (bright under any lighting) and an additive
 * halo around it, attached to the head bone so it follows the gallop.
 */
function addNose(rudolph: Object3D, offset: readonly [number, number, number]): MeshBasicMaterial {
  rudolph.updateMatrixWorld(true);
  let head: Object3D = rudolph;
  rudolph.traverse((child) => {
    if (child.name === 'Head') head = child;
  });
  const world = rudolph.localToWorld(new Vector3(...offset));
  const headScale = head.getWorldScale(new Vector3()).x;
  const rudolphScale = rudolph.getWorldScale(new Vector3()).x;
  const radius = (NOSE_RADIUS * rudolphScale) / headScale;

  const core = new Mesh(
    new SphereGeometry(radius, 16, 12),
    new MeshBasicMaterial({ color: NOSE_RED, toneMapped: false }),
  );
  const haloMaterial = new MeshBasicMaterial({
    color: NOSE_RED,
    transparent: true,
    opacity: 0.45,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const halo = new Mesh(new SphereGeometry(radius * 2.4, 16, 12), haloMaterial);
  const nose = new Group();
  nose.add(core, halo);
  nose.position.copy(head.worldToLocal(world));
  head.add(nose);
  return haloMaterial;
}

/** Seed of the gift look sequence: the same visit drops the same-looking gifts in tests. */
const GIFT_SEED = 2512;

interface GiftMeshes {
  root: Group;
  slots: {
    group: Group;
    paper: MeshStandardMaterial;
    ribbon: MeshStandardMaterial;
    gift: GiftSpec | null;
  }[];
  dispose(): void;
}

/**
 * A pool of wrapped boxes (FR-018): paper cube, a ribbon cross and a bow, sharing geometry; each
 * slot has its own materials for colour and fading. Hidden until a gift uses the slot.
 */
function createGiftMeshes(count: number): GiftMeshes {
  const box = new BoxGeometry(1, 1, 1);
  const bowLoop = (side: number) => {
    const loop = new TorusGeometry(0.16, 0.055, 6, 14);
    loop.rotateY(Math.PI / 2);
    loop.rotateZ(side * 0.6);
    loop.translate(side * 0.13, 0.62, 0);
    return loop;
  };
  const parts = [
    new BoxGeometry(1.04, 1.04, 0.2),
    new BoxGeometry(0.2, 1.04, 1.04),
    bowLoop(1),
    bowLoop(-1),
  ];
  const ribbon = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const root = new Group();
  const slots = Array.from({ length: count }, () => {
    const paper = new MeshStandardMaterial({ transparent: true, roughness: 0.6 });
    const band = new MeshStandardMaterial({ transparent: true, roughness: 0.35, metalness: 0.3 });
    const group = new Group();
    group.add(new Mesh(box, paper), new Mesh(ribbon, band));
    group.visible = false;
    root.add(group);
    return { group, paper, ribbon: band, gift: null as GiftSpec | null };
  });
  noCulling(root);
  return {
    root,
    slots,
    dispose() {
      box.dispose();
      ribbon.dispose();
      for (const slot of slots) {
        slot.paper.dispose();
        slot.ribbon.dispose();
      }
    },
  };
}

/** Light from above baked into the vertex colours: lid brightest, sides shaded, base dark. */
function bakeShade(geometry: BufferGeometry) {
  const normals = geometry.getAttribute('normal');
  const shades = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const ny = normals.getY(i);
    const nx = normals.getX(i);
    const shade = ny > 0.5 ? 1 : ny < -0.5 ? 0.45 : nx > 0.5 || nx < -0.5 ? 0.72 : 0.84;
    shades.fill(shade, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new BufferAttribute(shades, 3));
}

interface VisitedGiftMeshes {
  root: Group;
  paper: InstancedMesh;
  ribbon: InstancedMesh;
  dispose(): void;
}

/**
 * Gifts standing on visited cities (specs/011 FR-002, research R2): a paper box and a ribbon with
 * a bow, one instance per stop. Each instance matrix is a full model-to-clip matrix, so they are
 * drawn unlit (shade baked in) with an identity camera.
 */
function createVisitedGiftMeshes(count: number): VisitedGiftMeshes {
  const box = new BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  bakeShade(box);
  const bowLoop = (side: number) => {
    const loop = new TorusGeometry(0.17, 0.06, 6, 14);
    loop.rotateY(Math.PI / 2);
    loop.rotateZ(side * 0.6);
    loop.translate(side * 0.14, 1.1, 0);
    return loop;
  };
  const parts = [
    new BoxGeometry(1.05, 1.03, 0.2).translate(0, 0.5, 0),
    new BoxGeometry(0.2, 1.03, 1.05).translate(0, 0.5, 0),
    bowLoop(1),
    bowLoop(-1),
  ];
  const ribbonGeometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  bakeShade(ribbonGeometry);
  const paperMaterial = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const ribbonMaterial = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const paper = new InstancedMesh(box, paperMaterial, count);
  const ribbon = new InstancedMesh(ribbonGeometry, ribbonMaterial, count);
  paper.instanceMatrix.setUsage(DynamicDrawUsage);
  // Both meshes read the same instance matrices.
  ribbon.instanceMatrix = paper.instanceMatrix;
  paper.count = 0;
  ribbon.count = 0;
  const root = new Group();
  root.add(paper, ribbon);
  noCulling(root);
  return {
    root,
    paper,
    ribbon,
    dispose() {
      box.dispose();
      ribbonGeometry.dispose();
      paperMaterial.dispose();
      ribbonMaterial.dispose();
      paper.dispose();
      ribbon.dispose();
    },
  };
}

function paint(material: MeshStandardMaterial, colour: number) {
  material.color.set(colour);
  material.emissive.copy(material.color).multiplyScalar(SELF_GLOW);
}

export function createSleighLayer(options: SleighLayerOptions): SleighLayer {
  let map: MaplibreMap | undefined;
  let renderer: WebGLRenderer | undefined;
  let team: Team | undefined;
  let failed = false;
  let animating = false;
  const scene = new Scene();
  const camera = new Camera();
  const clip = new Matrix4();
  const start = performance.now();
  // Falling gifts (specs/007 US3): a pooled set of meshes, timed by journey time for release
  // and by real time for motion.
  const giftMeshes = createGiftMeshes(MAX_GIFTS);
  const giftPool = createGiftPool(MAX_GIFTS);
  const giftRng = mulberry32(GIFT_SEED);
  let lastGiftSimMs: number | null = null;
  const spin = new Quaternion();
  const startRotation = new Quaternion();
  const euler = new Euler();
  const axis = new Vector3();
  scene.add(giftMeshes.root);
  // Gifts on visited cities (specs/011 US1): their own scene, drawn with an identity camera.
  const cityScene = new Scene();
  const identity = new Camera();
  const cityGifts = createVisitedGiftMeshes(options.stops.length);
  const placer = createGiftPlacer(options.stops);
  const coloursOf = (bringer: Bringer) =>
    giftColours(bringer).map(({ paper, ribbon }) => ({
      paper: new Color(paper),
      ribbon: new Color(ribbon),
    }));
  // Santa's colourful wrapping, or Ježíšek's white, cream and gold (specs/012 FR-014).
  const colours: Record<Bringer, ReturnType<typeof coloursOf>> = {
    santa: coloursOf('santa'),
    jezisek: coloursOf('jezisek'),
  };
  const bringerNow = (): Bringer => options.getBringer?.() ?? 'santa';
  // Ježíšek's figure: built the first time he is shown (no download), kept until removed.
  let figure: BuiltJezisek | undefined;
  let drawnBringer: Bringer | null = null;
  // The team (or Ježíšek's group) hangs from a carrier that the home choreography moves (specs/014).
  const carrier = new Group();
  scene.add(carrier);
  // Sunlight (specs/015 R8): one sky + key pair per scene, in model space (the scenes' world), so
  // the key light points at the real sun whatever the team's yaw and bank.
  const sceneLights = (target: Scene) => {
    const sky = new HemisphereLight(0xffffff, 0x334466, 2.2);
    const key = new DirectionalLight(0xffffff, 1.6);
    key.position.set(0.6, 1, 0.8);
    target.add(sky, key, key.target);
    return { sky, key };
  };
  const teamLights = sceneLights(scene);
  // Refreshments (specs/016 R6): helper and mug ride with the team, stands get their own scene.
  const refreshments = createRefreshmentScene(carrier);
  const standLights = sceneLights(refreshments.standScene);
  // Funny encounters (specs/024 R3): their figures ride with the team, like the air-drop helper.
  const encounters = createEncounterScene(carrier, () => team?.herd ?? null);
  let encounterFailed = false;
  let angels: (Object3D | undefined)[] = [];
  // The homes (specs/014): their own scene, built for a gift-bringer the first time he is shown.
  const homeScene = new Scene();
  const homeLights = sceneLights(homeScene);
  const lighting: FrameLighting = {};
  /** Light a scene for a model at (lat, lng) facing `heading`, by the sun of the shown instant. */
  const light = (
    lights: ReturnType<typeof sceneLights>,
    sun: ReturnType<typeof sunPosition>,
    at: { lat: number; lng: number; heading: number },
    kind: LitKind,
  ) => {
    const lit = modelLighting(sun, at.lat, at.lng, at.heading, kind);
    const report = { keyIntensity: lit.keyIntensity, skyIntensity: lit.skyIntensity };
    if (lights === homeLights) lighting.home = report;
    else if (lights === teamLights) lighting.team = report;
    lights.key.position.set(...lit.keyDir);
    lights.key.intensity = lit.keyIntensity;
    lights.key.color.setHex(lit.keyColor);
    lights.sky.intensity = lit.skyIntensity;
    lights.sky.color.setHex(lit.skyColor);
    lights.sky.groundColor.setHex(lit.groundColor);
  };
  let homes: Partial<Record<Bringer, BuiltHomeModel>> = {};
  let shownHome: Bringer | null = null;
  const homeFor = (bringer: Bringer): BuiltHomeModel => {
    let built = homes[bringer];
    if (!built) {
      const layout = HOME_LAYOUTS[bringer];
      built = layout.kind === 'santa' ? buildHome(layout) : buildStable(layout);
      homeScene.add(built.root);
      homes = { ...homes, [bringer]: built };
    }
    return built;
  };
  cityScene.add(cityGifts.root);
  const giftFrame: GiftFrame = {
    zoom: 0,
    centerLat: 0,
    centerLng: 0,
    sizePx: 0,
    mainMatrix: [],
    fallbackMatrix: [],
    transition: 0,
    clippingPlane: [0, 0, 0, 0],
  };

  // Daylight per stop for the gifts' dimming, refreshed once per daylight tick (specs/015 R10).
  const giftDaylight = new Float32Array(options.stops.length).fill(1);
  let giftDaylightAt: number | null = null;
  const shade = new Color();
  const refreshGiftDaylight = (nowUtc: number, quality: Quality) => {
    const bucket = daylightBucket(nowUtc, quality);
    if (bucket === giftDaylightAt) return;
    giftDaylightAt = bucket;
    const sun = sunPosition(nowUtc);
    options.stops.forEach((stop, i) => {
      giftDaylight[i] = daylightAt(sun, stop.lat, stop.lng);
    });
  };

  /** Place every visited city's gift for this frame; returns how many are drawn. */
  const updateCityGifts = (args: CustomRenderMethodInput): number => {
    if (!map) return 0;
    const data = args.defaultProjectionData;
    const canvas = map.getCanvas();
    const center = map.getCenter();
    giftFrame.zoom = map.getZoom();
    giftFrame.centerLat = center.lat;
    giftFrame.centerLng = center.lng;
    giftFrame.sizePx = giftSizePx(giftFrame.zoom, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    });
    giftFrame.mainMatrix = data.mainMatrix;
    giftFrame.fallbackMatrix = data.fallbackMatrix;
    giftFrame.transition = data.projectionTransition;
    giftFrame.clippingPlane = data.clippingPlane;
    giftFrame.referenceW = placer.centreW(giftFrame);
    const visited = Math.min(options.getVisitedCount(), options.stops.length);
    const pops = options.getPops();
    const bringer = bringerNow();
    const matrices = cityGifts.paper.instanceMatrix.array;
    let shown = 0;
    for (let i = 0; i < visited; i++) {
      let scale = 1;
      for (const pop of pops) if (pop.stopIndex === i) scale = pop.scale;
      if (scale <= 0.001) continue;
      if (!placer.place(i, giftFrame, scale, matrices, shown * 16)) continue;
      const colour = colours[bringer][giftColourIndex(i, bringer)];
      if (colour) {
        // Dimmed on the night side (specs/015 FR-015): 55% at full night.
        const dim = GIFT_NIGHT_FLOOR + (1 - GIFT_NIGHT_FLOOR) * (giftDaylight[i] ?? 1);
        cityGifts.paper.setColorAt(shown, shade.copy(colour.paper).multiplyScalar(dim));
        cityGifts.ribbon.setColorAt(shown, shade.copy(colour.ribbon).multiplyScalar(dim));
      }
      shown++;
    }
    cityGifts.paper.count = shown;
    cityGifts.ribbon.count = shown;
    cityGifts.paper.instanceMatrix.needsUpdate = true;
    if (cityGifts.paper.instanceColor) cityGifts.paper.instanceColor.needsUpdate = true;
    if (cityGifts.ribbon.instanceColor) cityGifts.ribbon.instanceColor.needsUpdate = true;
    return shown;
  };

  const stopGifts = () => {
    lastGiftSimMs = null;
    giftPool.clear();
    for (const slot of giftMeshes.slots) slot.group.visible = false;
  };

  /** Release gifts due since the last frame and pose the living ones; returns their count. */
  // Per-frame work allocates nothing (FR-019): one pose and one visitor, reused.
  const pose = createPose();
  let shownGifts = 0;
  const poseSlot = (slot: number, gift: GiftSpec | null, ageS: number) => {
    const meshes = giftMeshes.slots[slot];
    if (!meshes) return;
    if (!gift || !giftPoseInto(gift, ageS, pose)) {
      meshes.group.visible = false;
      return;
    }
    shownGifts++;
    if (meshes.gift !== gift) {
      meshes.gift = gift;
      paint(meshes.paper, gift.colour);
      paint(meshes.ribbon, gift.ribbon);
    }
    const { group } = meshes;
    const p = pose.position;
    const r = gift.startRotation;
    const k = gift.spinAxis;
    group.visible = true;
    group.position.set(p[0], p[1], p[2]);
    startRotation.setFromEuler(euler.set(r[0], r[1], r[2]));
    spin.setFromAxisAngle(axis.set(k[0], k[1], k[2]), pose.spinAngle);
    group.quaternion.multiplyQuaternions(spin, startRotation);
    group.scale.setScalar(gift.size * Math.max(pose.scale, 1e-4));
    meshes.paper.opacity = pose.opacity;
    meshes.ribbon.opacity = pose.opacity;
  };

  const updateGifts = (state: JourneyState, quality: Quality): number => {
    const nowMs = performance.now();
    const nowSim = options.getNowUtc();
    const reduced = options.isReducedMotion();
    const due =
      nowSim === null ? 0 : releasesBetween(lastGiftSimMs, nowSim, emissionRate(state, reduced));
    lastGiftSimMs = nowSim;
    const limit = quality === 'low' ? MAX_GIFTS_LOW : MAX_GIFTS;
    for (let i = 0; i < due && giftPool.count(nowMs) < limit; i++) {
      giftPool.release(
        spawnGift(giftRng, state.phase === 'in-flight', reduced, bringerNow()),
        nowMs,
      );
    }
    shownGifts = 0;
    giftPool.forEachSlot(nowMs, poseSlot);
    return shownGifts;
  };

  const fail = (error: unknown) => {
    if (failed) return;
    failed = true;
    animating = false;
    if (team) carrier.remove(team.root);
    if (figure) carrier.remove(figure.root);
    options.onFrame?.({ shown: false, animated: false, visitedGifts: 0 });
    options.onFailed(error);
  };

  /** Draw the gifts on visited cities (specs/011 US1) under the team; returns how many. */
  const drawCityGifts = (gl: WebGL2RenderingContext, args: CustomRenderMethodInput): number => {
    if (!renderer) return 0;
    const nowUtc = options.getNowUtc();
    if (nowUtc !== null) refreshGiftDaylight(nowUtc, options.getQuality());
    const shown = updateCityGifts(args);
    if (shown === 0) return 0;
    renderer.resetState();
    renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    renderer.clearDepth();
    renderer.render(cityScene, identity);
    return shown;
  };

  const draw = (gl: WebGL2RenderingContext, args: CustomRenderMethodInput) => {
    if (!map || !renderer || !team) return;
    const bringer = bringerNow();
    if (bringer !== drawnBringer) {
      // A switch (specs/012): show the other figure; gifts already falling are cleared.
      if (drawnBringer !== null) stopGifts();
      if (bringer === 'jezisek' && !figure) {
        figure = buildJezisek();
        carrier.add(figure.root);
        angels = ANGEL_NAMES.map((name) => figure?.root.getObjectByName(name));
      }
      team.root.visible = bringer === 'santa';
      if (figure) figure.root.visible = bringer === 'jezisek';
      drawnBringer = bringer;
      options.onParts?.(bringer === 'jezisek' && figure ? figure.parts : team.parts);
    }
    if (bringer !== shownHome && options.getHome?.()) {
      // Only the chosen gift-bringer's home is shown (specs/014 FR-014), built the first time.
      const built = homeFor(bringer);
      for (const [owner, model] of Object.entries(homes)) model.root.visible = owner === bringer;
      shownHome = bringer;
      options.onHomeParts?.(built.parts);
    }
    const visitedGifts = options.isEnabled() ? drawCityGifts(gl, args) : 0;
    const state = options.isEnabled() ? options.getState() : null;
    if (!state) {
      stopGifts();
      animating = false;
      options.onFrame?.({ shown: false, animated: false, visitedGifts });
      return;
    }
    const { lat, lon: lng } = state.position;
    const heading = state.headingDeg;
    const zoom = map.getZoom();
    const center = map.getCenter();
    const canvas = map.getCanvas();
    const viewport = { width: canvas.clientWidth, height: canvas.clientHeight };
    const closeUp = options.getCloseUp?.() ?? null;
    const length = closeUpSizePx(zoom, viewport, closeUp);
    const data = args.defaultProjectionData;
    const transition = data.projectionTransition;

    /**
     * Model-to-clip matrix of a model space one `size` px long at a point and heading; null behind
     * the planet.
     */
    const clipAt = (atLng: number, atLat: number, atHeading: number, size: number): Mat4 | null => {
      const mercScale = pxToMercatorUnits(size, zoom);
      const mercModel = mercatorModelMatrix(
        atLng,
        atLat,
        atHeading,
        mercatorX(center.lng),
        mercScale,
        ALTITUDE * mercScale,
      );
      if (transition <= 0) return multiply(Array.from(data.mainMatrix), mercModel);
      const globeScale = pxToGlobeUnits(size, zoom, center.lat);
      const altitude = ALTITUDE * globeScale;
      const up = surfaceFrame(atLng, atLat).up;
      const lifted = [
        up[0] * (1 + altitude),
        up[1] * (1 + altitude),
        up[2] * (1 + altitude),
      ] as const;
      // Behind the planet: hidden like the other markers (FR-015).
      if (!isAboveHorizon(lifted, data.clippingPlane)) return null;
      const globeClip = multiply(
        Array.from(data.mainMatrix),
        globeModelMatrix(atLng, atLat, atHeading, globeScale, altitude),
      );
      const mercClip = multiply(Array.from(data.fallbackMatrix), mercModel);
      return blendMatrices(globeClip, mercClip, transition);
    };

    const quality = options.getQuality();
    const reduced = options.isReducedMotion();
    const still = quality === 'low' || reduced;
    const elapsedMs = performance.now() - start;
    // The home (specs/014): drawn in the home frame, the team's model space at the home point
    // with the departure heading, so the roll-out ends exactly in the flight pose.
    const home = options.getHome?.() ?? null;
    const nowSim = options.getNowUtc();
    const phase: HomePhase =
      home && nowSim !== null
        ? homePhase(nowSim, state.departureUtc, state.returnUtc, reduced)
        : AWAY_PHASE;
    const returnYaw =
      home && state.phase === 'returned' ? headingToYawRad(state.headingDeg - home.headingDeg) : 0;
    const layout = HOME_LAYOUTS[bringer];
    const pose = choreography(layout, phase, returnYaw);
    const homeModel = home ? homeFor(bringer) : undefined;
    // The home is map-sized (specs/014 R13): at home the team is drawn at the home's size and
    // turns into its own size through the glide.
    const homeLength = homeSizePx(zoom, viewport, center.lat);
    const homeMatrix = home ? clipAt(home.lng, home.lat, home.headingDeg, homeLength) : null;
    const atHome = pose.teamAtHome && home !== null;
    const teamMatrix = atHome ? homeMatrix : clipAt(lng, lat, heading, length);
    const carrierScale = atHome ? 1 + (length / homeLength - 1) * pose.flight : 1;
    const homeInfo = (shown: boolean): HomeFrameInfo => ({
      shown,
      bringer,
      kind: phase.kind,
      progress: phase.progress,
      carrier: {
        x: pose.carrier.position[0],
        y: pose.carrier.position[1],
        z: pose.carrier.position[2],
        yawRad: pose.carrier.yawRad,
      },
      ...(home && atHome
        ? { view: homeView(layout.kind, home, homeLength, pose, zoom, center.lat) }
        : {}),
    });

    // The pit-stop stands (specs/016 FR-010, FR-011): one model, drawn at the team's size at each
    // stand, beside the path, lit like a home so it stays readable at night. Drawn also while the
    // team is behind the planet, so every stand on the near side shows.
    const drawStands = (): number => {
      const stands = options.getStands?.() ?? [];
      if (!renderer || stands.length === 0 || nowSim === null) return 0;
      const model = refreshments.stand(bringer);
      model.animate(elapsedMs / 1000, still);
      const sun = sunPosition(nowSim);
      let drawn = 0;
      for (const stand of stands) {
        // The stand the team is parked at grows with it in a close-up; the others stay small.
        const size = closeUp && !isBeside(stand, { lng, lat }) ? sizePx(zoom, viewport) : length;
        const matrix = clipAt(stand.lng, stand.lat, stand.headingDeg, size);
        if (!matrix) continue;
        model.setUsed(stand.used);
        light(
          standLights,
          sun,
          { lat: stand.lat, lng: stand.lng, heading: stand.headingDeg },
          'home',
        );
        renderer.clearDepth();
        clip.fromArray(matrix);
        camera.projectionMatrix.copy(clip);
        camera.projectionMatrixInverse.copy(clip).invert();
        renderer.render(refreshments.standScene, camera);
        drawn++;
      }
      return drawn;
    };

    if (!teamMatrix && !homeMatrix) {
      stopGifts();
      animating = false;
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      drawStands();
      options.onFrame?.({ shown: false, animated: false, visitedGifts, home: homeInfo(false) });
      return;
    }

    // Refreshments (specs/016): the helper and the mug, and how high the team is at a pit stop.
    const refreshed = refreshments.update(
      bringer,
      atHome ? null : state.refreshment.current,
      elapsedMs / 1000,
      still,
    );
    // An encounter is a garnish: a failure there must not break the team's frame.
    let encountered: EncounterFrame = { kind: null, shown: false };
    try {
      encountered = encounters.update(
        bringer,
        atHome ? null : state.encounter.current,
        elapsedMs / 1000,
        still,
      );
    } catch (error) {
      if (!encounterFailed) console.warn('Encounter figures failed', error);
      encounterFailed = true;
    }
    // At the team's own size its origin hovers ALTITUDE of its own length above the ground: in
    // the home frame that is ALTITUDE · (scale - 1) lower. Landing at a pit stop brings it down
    // to the ground beside the stand (FR-008).
    carrier.position.set(
      pose.carrier.position[0],
      pose.carrier.position[1] + ALTITUDE * (carrierScale - 1) - ALTITUDE * (1 - refreshed.lift),
      pose.carrier.position[2],
    );
    carrier.rotation.set(0, pose.carrier.yawRad, 0);
    carrier.scale.setScalar(carrierScale);
    const airborne = !atHome || !nearly(pose.carrier.position, restOf(layout));
    // Standing beside a pit-stop stand: no gallop, no flight bob (user feedback on specs/016).
    const flying = airborne && !refreshed.parked;
    const frame = animationFrame(quality, elapsedMs);
    if (bringer === 'jezisek' && figure) {
      const jp = jezisekPose(elapsedMs / 1000, still);
      figure.body.position.y = jp.bob;
      const folded = refreshed.parked ? 1 : pose.wingsFolded;
      const wings = { ...jp.wings, strength: jp.wings.strength * (1 - folded) };
      wings.rest = FOLDED_WING_RAD * folded;
      for (const wing of figure.wings) wing.bend(wings);
      figure.root.rotation.z = atHome ? 0 : bankRollRad(state.bankDeg);
      angels.forEach((angel, i) => {
        const flight = ANGEL_FLIGHT[i as 0 | 1];
        const delta = pose.angels[i as 0 | 1];
        angel?.position.set(flight[0] + delta[0], flight[1] + delta[1], flight[2] + delta[2]);
      });
    } else {
      let harnessed = true;
      const { mixers } = team;
      team.deer.forEach((deer, i) => {
        const part = pose.reindeer[i];
        const flight = TEAM_LAYOUT.reindeer[i];
        const mixer = mixers[i];
        if (!part || !flight) return;
        const lined = nearly(part.position, flight.position) && Math.abs(part.yawRad) < 1e-6;
        harnessed &&= lined;
        let clipTime = 0;
        if (quality !== 'low' && mixer) {
          if (part.walking) clipTime = frame.clipTime * WALK_SPEED + mixer.phase;
          else if (lined && flying) clipTime = frame.clipTime + mixer.phase;
        }
        mixer?.mixer.setTime(clipTime);
        // Standing in the stalls or at a pit stop: a gentle sway instead of a frozen pose (FR-008).
        const standing = !part.walking && (!lined || refreshed.parked);
        const sway = standing ? idleSway(elapsedMs / 1000, i, still) : NO_SWAY;
        deer.position.set(...part.position);
        deer.rotation.set(sway.nodRad * 0.3, part.yawRad + sway.yawRad, 0);
      });
      const sleighPart = pose.sleigh;
      if (sleighPart) {
        team.sleigh.position.set(...sleighPart.position);
        team.sleigh.rotation.y = sleighPart.yawRad;
        harnessed &&=
          nearly(sleighPart.position, TEAM_LAYOUT.sleigh.position) &&
          Math.abs(sleighPart.yawRad) < 1e-6;
      }
      if (team.reins) team.reins.visible = harnessed;
      team.root.position.y = flying ? frame.bob * 0.5 : 0;
      team.root.rotation.z = atHome ? 0 : bankRollRad(state.bankDeg);
      team.noseHalo.opacity = 0.45 * frame.noseGlow;
    }
    if (homeModel) {
      homeModel.setDoors(pose.doors);
      homeModel.animate(elapsedMs / 1000, still);
    }
    // Sunlight of the shown instant at the model's place (specs/015 FR-011): the home and the team
    // parked in it light like the home (cosy in polar night, US4).
    if (nowSim !== null) {
      const sun = sunPosition(nowSim);
      if (home) {
        light(homeLights, sun, { lat: home.lat, lng: home.lng, heading: home.headingDeg }, 'home');
      }
      light(
        teamLights,
        sun,
        home && atHome
          ? { lat: home.lat, lng: home.lng, heading: home.headingDeg }
          : { lat, lng, heading },
        atHome ? 'home' : 'team',
      );
    }
    const activeGifts = teamMatrix ? updateGifts(state, quality) : 0;
    if (!teamMatrix) stopGifts();

    renderer.resetState();
    // three.js keeps the canvas size it saw at creation and re-applies it on every render: follow
    // the live drawing buffer (resizes, devicePixelRatio and low-quality pixel ratio changes).
    renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    // Own depth: the home and team parts sort among themselves and draw over the path and stops.
    renderer.clearDepth();
    const viewThrough = (matrix: Mat4) => {
      clip.fromArray(matrix);
      camera.projectionMatrix.copy(clip);
      camera.projectionMatrixInverse.copy(clip).invert();
    };
    if (homeMatrix && homeModel) {
      viewThrough(homeMatrix);
      renderer.render(homeScene, camera);
    }
    const standsDrawn = drawStands();
    const refreshmentInfo = { ...refreshed, stands: standsDrawn };
    if (teamMatrix) {
      // At home the team shares the home's depth (parked inside the garage and stables); in
      // flight it draws over everything, as before.
      if (!atHome) renderer.clearDepth();
      viewThrough(teamMatrix);
      renderer.render(scene, camera);
    }

    animating = quality === 'high';
    const homeShown = homeInfo(homeMatrix !== null && homeModel !== undefined);
    if (!teamMatrix) {
      options.onFrame?.({
        shown: false,
        animated: animating,
        visitedGifts,
        home: homeShown,
        lighting,
        refreshment: refreshmentInfo,
        encounter: { kind: encountered.kind, shown: false },
      });
      return;
    }
    options.onFrame?.({
      shown: true,
      animated: animating,
      placement: {
        lng,
        lat,
        headingDeg: heading,
        bankDeg: state.bankDeg,
        sizePx: length,
        closeUp: closeUp?.amount ?? 0,
        pose: frame.clipTime,
      },
      gifts: { active: activeGifts, released: giftPool.released },
      visitedGifts,
      home: homeShown,
      lighting,
      refreshment: refreshmentInfo,
      encounter: encountered,
    });
  };

  return {
    id: SLEIGH_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(added, gl) {
      map = added;
      try {
        renderer = new WebGLRenderer({ canvas: added.getCanvas(), context: gl, antialias: true });
        renderer.autoClear = false;
        // Viewport values are given in drawing-buffer pixels (see draw).
        renderer.setPixelRatio(1);
      } catch (error) {
        fail(error);
        return;
      }
      loadTeam()
        .then((loaded) => {
          // Removed (or failed) while loading: nothing will ever draw this team.
          if (failed || !map) {
            disposeTeam(loaded.root);
            return;
          }
          team = loaded;
          carrier.add(loaded.root);
          // The figure shown is chosen (and its parts reported) on the first frame drawn.
          drawnBringer = null;
          options.onLoaded();
          added.triggerRepaint();
        })
        .catch(fail);
    },
    render(gl, args) {
      if (failed) return;
      try {
        draw(gl, args);
      } catch (error) {
        fail(error);
      }
    },
    onRemove() {
      map = undefined;
      animating = false;
      // Also called when the WebGL context is lost (MapLibre destroys its style, this layer
      // included) or MapLibre's workers restart (MapView removes the layer itself); MapView builds
      // a new team once the style is rebuilt (specs/010). A loss is not a model failure.
      // The context belongs to MapLibre: free our GPU resources only, never the context.
      // renderer.dispose() also removes three.js's context listeners from MapLibre's canvas.
      if (team) {
        carrier.remove(team.root);
        disposeTeam(team.root);
      }
      if (figure) {
        carrier.remove(figure.root);
        figure.dispose();
        figure = undefined;
        angels = [];
      }
      for (const built of Object.values(homes)) {
        homeScene.remove(built.root);
        built.dispose();
      }
      homes = {};
      shownHome = null;
      refreshments.dispose();
      encounters.dispose();
      drawnBringer = null;
      stopGifts();
      scene.remove(giftMeshes.root);
      giftMeshes.dispose();
      cityScene.remove(cityGifts.root);
      cityGifts.dispose();
      team = undefined;
      renderer?.dispose();
      renderer = undefined;
    },
  };
}
