// Which camera inputs are on, per view and follow state (specs/005 research R5, data-model.md
// "Camera control plan"). The 2D map stays flat and north-up (FR-014); the globe can be turned
// and tilted, and while following it orbits around Santa instead of panning (FR-003).
import type { View } from '@santa/core';

export interface CameraControlPlan {
  /** One-finger / left-mouse drag pans the map. */
  dragPan: boolean;
  /** Right-drag, Ctrl-drag, two-finger twist and tilt, Shift + arrows. */
  rotateAndPitch: boolean;
  /** Wheel and pinch zoom at the centre (on whoever is followed) rather than at the pointer. */
  zoomAroundCenter: boolean;
  /**
   * Our own orbit handler (orbit.ts): left drag and arrows turn and tilt around Santa, and
   * double-click zooms at the centre, so MapLibre's double-click zoom (at the pointer) is off.
   */
  orbit: boolean;
}

export function cameraControlPlan(view: View, following: boolean): CameraControlPlan {
  if (view === '2d') {
    return { dragPan: true, rotateAndPitch: false, zoomAroundCenter: following, orbit: false };
  }
  return {
    dragPan: !following,
    rotateAndPitch: true,
    zoomAroundCenter: following,
    orbit: following,
  };
}

interface Toggle {
  enable(): unknown;
  disable(): unknown;
}

/** Zoom handlers that can zoom at the centre instead of the pointer. */
interface ZoomToggle {
  enable(options?: { around: 'center' }): unknown;
  disable(): unknown;
}

/** The parts of MapLibre's handlers used here. */
export interface CameraControlsMap {
  dragPan: Toggle;
  dragRotate: Toggle;
  touchPitch: Toggle;
  doubleClickZoom: Toggle;
  scrollZoom: ZoomToggle;
  touchZoomRotate: ZoomToggle & { enableRotation(): unknown; disableRotation(): unknown };
  keyboard: { enableRotation(): unknown; disableRotation(): unknown };
}

export function applyCameraControls(map: CameraControlsMap, plan: CameraControlPlan): void {
  if (plan.dragPan) map.dragPan.enable();
  else map.dragPan.disable();

  if (plan.rotateAndPitch) {
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
    map.keyboard.enableRotation();
  } else {
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }

  if (plan.orbit) map.doubleClickZoom.disable();
  else map.doubleClickZoom.enable();

  // enable() without options sets zooming back to the pointer. Off first: MapLibre's scroll handler
  // ignores enable(), anchor included, while it is on (specs/026 research R1).
  const around = plan.zoomAroundCenter ? ({ around: 'center' } as const) : undefined;
  map.scrollZoom.disable();
  map.scrollZoom.enable(around);
  map.touchZoomRotate.enable(around);
}
