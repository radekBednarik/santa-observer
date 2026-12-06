import { describe, expect, it } from 'vitest';
import {
  applyCameraControls,
  cameraControlPlan,
  type CameraControlsMap,
} from './cameraControls.ts';

function fakeMap() {
  const calls: string[] = [];
  const toggle = (name: string) => ({
    enable: (options?: { around?: string }) => {
      calls.push(`${name}:on${options?.around ? `@${options.around}` : ''}`);
    },
    disable: () => {
      calls.push(`${name}:off`);
    },
  });
  const map: CameraControlsMap = {
    dragPan: toggle('dragPan'),
    dragRotate: toggle('dragRotate'),
    touchPitch: toggle('touchPitch'),
    doubleClickZoom: toggle('dblClickZoom'),
    scrollZoom: toggle('scrollZoom'),
    touchZoomRotate: {
      ...toggle('touchZoom'),
      enableRotation: () => calls.push('touchRotate:on'),
      disableRotation: () => calls.push('touchRotate:off'),
    },
    keyboard: {
      enableRotation: () => calls.push('keyboardRotate:on'),
      disableRotation: () => calls.push('keyboardRotate:off'),
    },
  };
  return { map, calls };
}

describe('cameraControlPlan', () => {
  it('keeps the 2D map flat and north-up, following or not (FR-014)', () => {
    for (const following of [false, true]) {
      expect(cameraControlPlan('2d', following)).toEqual({
        dragPan: true,
        rotateAndPitch: false,
        zoomAroundCenter: false,
        orbit: false,
      });
    }
  });

  it('lets the visitor turn and tilt the globe when not following (FR-007)', () => {
    expect(cameraControlPlan('3d', false)).toEqual({
      dragPan: true,
      rotateAndPitch: true,
      zoomAroundCenter: false,
      orbit: false,
    });
  });

  it('orbits instead of panning, and zooms at the centre, while following on the globe (FR-003)', () => {
    expect(cameraControlPlan('3d', true)).toEqual({
      dragPan: false,
      rotateAndPitch: true,
      zoomAroundCenter: true,
      orbit: true,
    });
  });
});

describe('applyCameraControls', () => {
  it('turns every rotate and pitch input off in 2D', () => {
    const env = fakeMap();
    applyCameraControls(env.map, cameraControlPlan('2d', true));
    expect(env.calls).toEqual([
      'dragPan:on',
      'dragRotate:off',
      'touchPitch:off',
      'touchRotate:off',
      'keyboardRotate:off',
      'dblClickZoom:on',
      'scrollZoom:on',
      'touchZoom:on',
    ]);
  });

  it('turns rotate and pitch on, pan off and zoom around the centre while following in 3D', () => {
    const env = fakeMap();
    applyCameraControls(env.map, cameraControlPlan('3d', true));
    expect(env.calls).toEqual([
      'dragPan:off',
      'dragRotate:on',
      'touchPitch:on',
      'touchRotate:on',
      'keyboardRotate:on',
      'dblClickZoom:off',
      'scrollZoom:on@center',
      'touchZoom:on@center',
    ]);
  });

  it('zooms at the pointer again once following stops', () => {
    const env = fakeMap();
    applyCameraControls(env.map, cameraControlPlan('3d', false));
    expect(env.calls).toContain('scrollZoom:on');
    expect(env.calls).toContain('touchZoom:on');
    expect(env.calls).toContain('dragPan:on');
  });
});
