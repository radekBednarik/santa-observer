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
  // Like MapLibre's scroll handler: on from the start, and enable() is ignored while it is on.
  let scrollOn = true;
  let scrollAnchor = 'pointer';
  const map: CameraControlsMap = {
    dragPan: toggle('dragPan'),
    dragRotate: toggle('dragRotate'),
    touchPitch: toggle('touchPitch'),
    doubleClickZoom: toggle('dblClickZoom'),
    scrollZoom: {
      enable: (options) => {
        if (scrollOn) return;
        scrollOn = true;
        scrollAnchor = options?.around ?? 'pointer';
      },
      disable: () => {
        scrollOn = false;
      },
    },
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
  return { map, calls, scroll: () => (scrollOn ? scrollAnchor : 'off') };
}

describe('cameraControlPlan', () => {
  it('keeps the 2D map flat and north-up, zooming at the centre while following (specs/026)', () => {
    for (const following of [false, true]) {
      expect(cameraControlPlan('2d', following)).toEqual({
        dragPan: true,
        rotateAndPitch: false,
        zoomAroundCenter: following,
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
    applyCameraControls(env.map, cameraControlPlan('2d', false));
    expect(env.calls).toEqual([
      'dragPan:on',
      'dragRotate:off',
      'touchPitch:off',
      'touchRotate:off',
      'keyboardRotate:off',
      'dblClickZoom:on',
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
      'touchZoom:on@center',
    ]);
  });

  it('zooms at the pointer again once following stops', () => {
    const env = fakeMap();
    applyCameraControls(env.map, cameraControlPlan('3d', false));
    expect(env.calls).toContain('touchZoom:on');
    expect(env.calls).toContain('dragPan:on');
  });

  it.each(['2d', '3d'] as const)(
    'moves the wheel zoom between the pointer and the centre as following changes in %s (specs/026)',
    (view) => {
      const env = fakeMap();
      const anchors = [false, true, false, true].map((following) => {
        applyCameraControls(env.map, cameraControlPlan(view, following));
        return env.scroll();
      });
      expect(anchors).toEqual(['pointer', 'center', 'pointer', 'center']);
    },
  );
});
