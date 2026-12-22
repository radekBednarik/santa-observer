# Research: Zoom Stays on the Followed Gift-Bringer

## R1. Why the wheel still zooms at the pointer on the globe

- **Finding**: `ScrollZoomHandler.enable(options)` in MapLibre 6.20 starts with
  `if (this.isEnabled()) return;`. The handler is on from the start, so `{ around: 'center' }` is
  dropped. The touch handler has no such guard. The unit test only recorded calls on a fake.
- **Decision**: call `disable()` before `enable(options)`.
- **Alternatives**: setting the private `_aroundCenter` (not public API); an own wheel handler
  (duplicates MapLibre's easing).

## R2. Keeping up with a moving gift-bringer during the zoom

- **Finding**: the follow loop skips frames while `map.isMoving()`, because `jumpTo` cuts a running
  ease. The gift-bringer flies on and the camera jumps after them at the end.
- **Decision**: `map.setTransformCameraUpdate()` returns the followed centre for every movement
  frame. MapLibre draws the adjusted camera and commits it at `moveend`, so nothing snaps back. It
  covers every input, including those with no centre option (2D double-click, box zoom, keys).
- The wheel handler also waits 200 ms after its last frame while `isMoving()` stays true and no
  frames come. When no movement frame came for two follow frames, no ease can be running, so the
  loop recentres with `jumpTo`, which does not disturb gesture handlers.
- **Alternatives**: only R1 (leaves drift, keys and 2D double-click); custom easing (more code).
- **Note**: the hook must return a `LngLat` instance. `next.center.wrap()` gives a fresh one without
  importing `maplibre-gl` eagerly.

## R3. Telling a 2D zoom from a 2D pan

- `zoomstart` and the wheel are zooms: keep following.
- `dragstart` is a pan, unless its touch event has two or more touches (a pinch's midpoint moves).
- `movestart` fires for both, so it tells nothing; a drag has its own `dragstart`.
- Unmodified arrow keys pan: following stops on the `keydown`, before MapLibre handles it. With
  reduced motion MapLibre draws the whole pan before `movestart`, and the lock would swallow it.
- `rotatestart` and `pitchstart` cannot come from the visitor in 2D; they keep stopping, as before.

## R4. R1 is still needed with R2

- On the globe the zoom depends on the latitude of the proposed centre. Zooming at the pointer under
  the lock would let the unseen proposal wander and change the zoom speed.

## R5. The pole constraint must not read the map's camera

- **Finding**: `poleConstrain`'s caller read `map.getMinZoom()` inside the constraint. Those getters
  read the drawn camera, which applies the centre lock, which constrains again: endless recursion.
- **Decision**: read the limits once, when the constraint is installed; the app never changes them.

## R6. A quality drop must not end a pinch

- **Finding** (slow CI runner, reproduced locally): low quality calls `map.setPixelRatio()`, which
  resizes the map, and `Map.resize()` calls `stop()`. That resets every gesture handler: a pinch
  stops zooming until the fingers are lifted, with Follow on or off. Older than this feature.
- **Decision**: `whenStill()` applies the pixel ratio once `map.isMoving()` is false, checked again at
  each `moveend`, because following ends moves of its own (R2) during a gesture.
- **Alternatives**: a looser test (hides a fault visitors on slow phones meet).
