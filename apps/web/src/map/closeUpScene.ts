// What a close-up shows (specs/025 research R1 to R3, R5): for each refreshment and encounter, how
// large the gift-bringer is drawn, and which point in the air the camera looks at. Pure and free of
// three.js: the follow camera (2D bundle) and the 3D layer both use it.
import type { Bringer, EncounterKind } from '@santa/core';
import type { Triple } from './model/layout.ts';
import { GROWTH, pxToGlobeUnits, sizePx, TEAM_ALTITUDE, type Viewport } from './model/size.ts';

export interface CloseUpSceneId {
  kind: EncounterKind | 'pit-stop' | 'air-drop';
  bringer: Bringer;
}

/** A close-up in progress, as the follow controller hands it to the 3D layer. */
export interface CloseUpView {
  scene: CloseUpSceneId;
  /** 0 = the usual size and aim, 1 = fully in the close-up (already eased). */
  amount: number;
  /** Zoom levels the visitor added by hand since taking over the camera. */
  handZoom: number;
}

export interface Framing {
  /** Team length as a share of the shorter screen side. */
  share: number;
  /** The middle of the scene, in team space (layout.ts: +X left, +Y up, +Z forward). */
  focus: Triple;
}

/**
 * Everything a scene shows in its act lies within `0.5 / share` of its focus, so it fits whatever
 * way the camera looks (encounterModel.test.ts measures the figures).
 */
const FRAMING: Readonly<Record<CloseUpSceneId['kind'], Framing>> = {
  'pit-stop': { share: 0.5, focus: [0.3, 0.05, -0.05] },
  'air-drop': { share: 0.5, focus: [0, 0.4, -0.2] },
  jets: { share: 0.38, focus: [0, 0.15, -0.1] },
  ufo: { share: 0.35, focus: [-0.4, 0.45, 0.05] },
  parallel: { share: 0.4, focus: [0.1, 0.05, 0] },
  stork: { share: 0.4, focus: [-0.35, 0.1, 0] },
  station: { share: 0.35, focus: [0, 0.3, 0] },
  geese: { share: 0.37, focus: [-0.52, 0.15, 0] },
  balloons: { share: 0.4, focus: [-0.3, 0.35, 0] },
};
/** Santa's whole team at true scale beside Ježíšek: the scene fits only at a smaller share. */
const SANTA_VISITS: Framing = { share: 0.28, focus: [0.4, 0.15, 0.95] };

/** Ježíšek's helpers hover higher over him, as he stands taller than the sleigh (024 poses). */
const COCOA_DROP: Framing = { share: 0.46, focus: [0, 0.65, 0] };

export function framing({ kind, bringer }: CloseUpSceneId): Framing {
  if (kind === 'air-drop' && bringer === 'jezisek') return COCOA_DROP;
  return kind === 'parallel' && bringer === 'jezisek' ? SANTA_VISITS : FRAMING[kind];
}

/** How far the visitor's own zooming may shrink or grow the enlarged team. */
const HAND_FACTOR = { min: 0.4, max: 1.6 } as const;

/** Length of the team in CSS pixels, close-up included (sizePx outside one). */
export function closeUpSizePx(zoom: number, viewport: Viewport, view: CloseUpView | null): number {
  const usual = sizePx(zoom, viewport);
  if (!view || view.amount <= 0) return usual;
  const byHand = Math.min(
    HAND_FACTOR.max,
    Math.max(HAND_FACTOR.min, 2 ** (GROWTH * view.handZoom)),
  );
  const target = framing(view.scene).share * Math.min(viewport.width, viewport.height) * byHand;
  return usual + (Math.max(usual, target) - usual) * view.amount;
}

const RAD = Math.PI / 180;
/** Steeper tilts would push the aim far towards the horizon. */
const MAX_AIM_PITCH = 60;
/** The pixel scale depends on the centre's latitude: a few rounds settle it. */
const AIM_ROUNDS = 3;

/**
 * Where the camera centres so that the scene's focus, up in the air, is in the middle of the
 * screen: a point `h` above the ground shows where the ground `h · tan(pitch)` further along the
 * view does (research R3).
 */
export function closeUpCenter(options: {
  /** The gift-bringer, [lng, lat]. */
  position: [number, number];
  headingDeg: number;
  /** The team's drawn length, CSS pixels. */
  lengthPx: number;
  zoom: number;
  bearing: number;
  pitch: number;
  /** Pixels the scene moves up the screen, clear of the phone's info sheet; default 0. */
  raisePx?: number;
  view: CloseUpView | null;
}): [number, number] {
  const { position, view } = options;
  if (!view || view.amount <= 0) return position;
  const [x, y, z] = framing(view.scene).focus;
  const h = options.headingDeg * RAD;
  const b = options.bearing * RAD;
  const pitch = Math.min(MAX_AIM_PITCH, Math.max(0, options.pitch)) * RAD;
  // Raising the scene aims the camera nearer to the viewer; tilted ground is foreshortened.
  const raised = (options.raisePx ?? 0) / options.lengthPx / Math.cos(pitch);
  const lifted = (y + TEAM_ALTITUDE) * Math.tan(pitch) - raised;
  // Team lengths east and north: forward is (sin h, cos h), left is (-cos h, sin h).
  const east = z * Math.sin(h) - x * Math.cos(h) + lifted * Math.sin(b);
  const north = z * Math.cos(h) + x * Math.sin(h) + lifted * Math.cos(b);
  const px = Math.hypot(east, north) * options.lengthPx * view.amount;
  const course = Math.atan2(east, north);
  let center = position;
  for (let i = 0; i < AIM_ROUNDS; i++) {
    const distance = Math.atan(pxToGlobeUnits(px, options.zoom, center[1]));
    center = destination(position, course, distance);
  }
  return center;
}

/** The point `distance` (radians) from `from` along the initial `course` (radians). */
function destination(from: [number, number], course: number, distance: number): [number, number] {
  const lat = from[1] * RAD;
  const sinLat =
    Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(course);
  const to = Math.asin(Math.min(1, Math.max(-1, sinLat)));
  const dLng = Math.atan2(
    Math.sin(course) * Math.sin(distance) * Math.cos(lat),
    Math.cos(distance) - Math.sin(lat) * sinLat,
  );
  const lng = from[0] + dLng / RAD;
  return [((((lng + 180) % 360) + 360) % 360) - 180, to / RAD];
}
