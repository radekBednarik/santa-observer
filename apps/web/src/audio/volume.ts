// Sleigh-bell volume from the camera's distance to Santa (specs/007 research R8). One formula for the
// 2D and 3D views: both are the same MapLibre camera, so switching views keeps the volume.
import { greatCircleDistanceKm, initialBearingDeg } from '@santa/core';

/** Full volume at or below this camera distance (about zoom 6 over the equator). */
export const NEAR_KM = 1600;
/** Silent at or beyond this distance (about the zoom 1.4 start view). */
export const FAR_KM = 40_000;
/** Loudest gain of the effects; the bells stay far below it (BELL_MAX_GAIN). */
export const MAX_GAIN = 0.6;
/** The status view has no camera: a fixed, moderate level (spec FR-010). */
export const STATUS_VIEW_GAIN = MAX_GAIN / 2;

/** MapLibre's default vertical field of view. */
const FOV_DEG = 36.87;
/** A fixed viewport height, so the window size does not change loudness. */
const REFERENCE_HEIGHT_PX = 900;
const TILE_SIZE = 512;
const EQUATOR_KM = 40_075.016686;
const MAX_LAT = 85.051129;
const RAD = Math.PI / 180;
/** Camera to map-centre distance in CSS pixels (MapLibre: 0.5 / tan(fov / 2) × height). */
const CAMERA_TO_CENTER_PX = (0.5 / Math.tan((FOV_DEG / 2) * RAD)) * REFERENCE_HEIGHT_PX;

export interface CameraView {
  center: { lng: number; lat: number };
  zoom: number;
  /** Degrees from straight down. */
  pitch: number;
  /** Degrees clockwise from north. */
  bearing: number;
}

/** Straight-line distance from the map camera to Santa, in km (local flat-earth frame). */
export function cameraDistanceKm(view: CameraView, santa: { lat: number; lon: number }): number {
  const lat = Math.min(MAX_LAT, Math.max(-MAX_LAT, view.center.lat));
  const kmPerPx = (EQUATOR_KM * Math.cos(lat * RAD)) / (TILE_SIZE * 2 ** view.zoom);
  const camera = CAMERA_TO_CENTER_PX * kmPerPx;
  const pitch = view.pitch * RAD;
  const back = (view.bearing + 180) * RAD;
  // Camera position relative to the map centre: east, north, up.
  const ce = camera * Math.sin(pitch) * Math.sin(back);
  const cn = camera * Math.sin(pitch) * Math.cos(back);
  const cu = camera * Math.cos(pitch);
  const centre = { lat: view.center.lat, lon: view.center.lng };
  const ground = greatCircleDistanceKm(centre, santa);
  const direction = ground > 0 ? initialBearingDeg(centre, santa) * RAD : 0;
  const se = ground * Math.sin(direction);
  const sn = ground * Math.cos(direction);
  return Math.hypot(se - ce, sn - cn, cu);
}

/** Gain for a camera distance: MAX_GAIN near, 0 far, squared log falloff in between. */
export function gainForDistance(km: number): number {
  if (!(km >= 0)) return 0;
  if (km <= NEAR_KM) return MAX_GAIN;
  if (km >= FAR_KM) return 0;
  const t = (Math.log(FAR_KM) - Math.log(km)) / (Math.log(FAR_KM) - Math.log(NEAR_KM));
  return MAX_GAIN * t * t;
}

/** Loudest bell gain (specs/027 research R5): about 9 dB under the music at the closest camera. */
export const BELL_MAX_GAIN = 0.25;

/**
 * The bells' own gain for a distance gain: faint, and with a smaller spread than the effects have,
 * so that they are neither prominent up close nor lost at the usual following distance.
 */
export function bellGain(distanceGain: number): number {
  if (!(distanceGain > 0)) return 0;
  return BELL_MAX_GAIN * Math.sqrt(Math.min(1, distanceGain / MAX_GAIN));
}
