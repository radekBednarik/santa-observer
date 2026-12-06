// The map camera as last drawn (specs/007 T014): MapView publishes it every frame and the sleigh-bell
// volume reads it. null while no map is shown (status view, before the map is ready).
import type { CameraView } from './volume.ts';

let current: CameraView | null = null;

export const cameraProbe = {
  get(): CameraView | null {
    return current;
  },
  set(view: CameraView): void {
    current = view;
  },
  clear(): void {
    current = null;
  },
};
