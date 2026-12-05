// Follow Santa (FR-012): while on, keep Santa centred; any user-initiated camera move turns it off.
import type { JourneyState } from '@santa/core';
import { santaFeature, type Projection } from './layers.ts';

/** Camera events that can come from the user (MapLibre sets `originalEvent` only for those). */
export const USER_CAMERA_EVENTS = ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const;

export interface FollowMap {
  jumpTo(options: { center: [number, number] }): unknown;
  on(type: string, listener: (event: { originalEvent?: unknown }) => void): unknown;
  off(type: string, listener: (event: { originalEvent?: unknown }) => void): unknown;
}

export interface FollowController {
  /** Frame listener: re-centre on Santa while following. */
  update(state: JourneyState): void;
  dispose(): void;
}

export function createFollowController(options: {
  map: FollowMap;
  isFollowing: () => boolean;
  stopFollowing: () => void;
  projection: () => Projection;
  /** Where pointers go down on the map (the canvas container). */
  pointerTarget: EventTarget;
  /** Where pointers are released (the window: release may happen outside the map). */
  releaseTarget: EventTarget;
}): FollowController {
  const { map } = options;
  // jumpTo() stops any camera interaction in progress, so re-centring every frame would kill a
  // drag before MapLibre recognises it (dragstart would never fire). Pause while a pointer is
  // down; a click resumes following, a drag fires dragstart and turns following off.
  let pointerDown = false;
  const onPointerDown = () => {
    pointerDown = true;
  };
  const onPointerUp = () => {
    pointerDown = false;
  };
  options.pointerTarget.addEventListener('pointerdown', onPointerDown);
  options.releaseTarget.addEventListener('pointerup', onPointerUp);
  options.releaseTarget.addEventListener('pointercancel', onPointerUp);
  const onUserCamera = (event: { originalEvent?: unknown }) => {
    // Our own jumpTo calls have no originalEvent and must not cancel following.
    if (event.originalEvent !== undefined && options.isFollowing()) options.stopFollowing();
  };
  for (const type of USER_CAMERA_EVENTS) map.on(type, onUserCamera);

  return {
    update(state) {
      if (pointerDown || !options.isFollowing()) return;
      const [lon, lat] = santaFeature(state, options.projection()).geometry.coordinates as [
        number,
        number,
      ];
      map.jumpTo({ center: [lon, lat] });
    },
    dispose() {
      for (const type of USER_CAMERA_EVENTS) map.off(type, onUserCamera);
      options.pointerTarget.removeEventListener('pointerdown', onPointerDown);
      options.releaseTarget.removeEventListener('pointerup', onPointerUp);
      options.releaseTarget.removeEventListener('pointercancel', onPointerUp);
    },
  };
}
