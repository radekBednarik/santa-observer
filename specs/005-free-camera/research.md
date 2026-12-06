# Research: Free Camera on the Globe

All findings checked against the installed MapLibre GL JS 6.20.0 sources
(`node_modules/.pnpm/maplibre-gl@6.20.0_*/node_modules/maplibre-gl/src`) on 2026-12-06.

## R1 - Can Follow keep re-centring every frame while the visitor gestures?

- **Decision**: Yes. Keep the per-frame `jumpTo` in the follow controller, but pass only
  `center` (plus `bearing` in the chase view or during a compass reset), never `pitch` after the
  start of following.
- **Rationale**: `Camera.jumpTo` calls `this._scheduler.interrupt()`, which only stops camera
  animations (`easeTo`/`flyTo` segments). Gesture handlers in `handler_manager.ts` apply their
  deltas to the current transform each frame and are not stopped by it (only `Map.stop()` stops
  handlers). Rotation, pitch and zoom deltas therefore combine with our centre update. Inertia
  after a gesture is an `easeTo` and is cut by the next frame's `jumpTo`; that is acceptable
  (the camera simply stops where the hand left it).
- **Alternatives considered**: pausing follow during gestures and resuming after (Santa drifts
  off-centre while dragging, violates FR-003); `easeTo` per frame (fights with gestures).

## R2 - Orbit with one-finger / left-mouse drag while following

- **Decision**: An own small orbit handler (`apps/web/src/map/orbit.ts`) on the canvas
  container using Pointer Events, active only while following on the globe. In that state
  MapLibre's `dragPan` (mouse and one-finger touch pan) is disabled. Horizontal movement turns
  the bearing (0.5° per px, dragging right turns the globe the same way MapLibre's rotate does),
  vertical movement changes pitch (-0.5° per px, MapLibre's `pitchSpeed`). Applied with
  `jumpTo({ bearing, pitch })`. A second pointer cancels the orbit so MapLibre's two-finger
  handlers take over.
- **Rationale**: MapLibre's mouse rotate/pitch handlers are hard-wired to the right button or
  Ctrl + left (`mouse.ts` `checkCorrectEvent`), and there is no option to map them to a plain
  left drag. A 60-line handler with a pure delta function is simpler and unit-testable.
- **Alternatives considered**: synthesising right-button events (fragile); swapping handler
  internals (private API).

## R3 - Zoom while following keeps Santa centred

- **Decision**: While following on the globe, enable `scrollZoom` and `touchZoomRotate` with
  `{ around: 'center' }`; otherwise the defaults (zoom around the pointer). Double-click zoom stays
  as is; the next frame re-centres.
- **Rationale**: Both handlers support `around: 'center'` (`scroll_zoom.ts`,
  `two_fingers_touch.ts`). Zooming around the pointer would move the centre for one frame and
  jitter.

## R4 - Arrow keys orbit while following

- **Decision**: A capture-phase `keydown` listener on the canvas container (the element
  MapLibre's `HandlerManager` binds its bubbling `keydown` to) handles the four arrow keys while
  following on the globe: left/right ±15° bearing, up/down ±10° pitch (MapLibre's own
  `bearingStep`/`pitchStep`), then `stopImmediatePropagation()` + `preventDefault()` so
  MapLibre does not pan. `+`/`-` still zoom through MapLibre. With Shift the same keys keep
  MapLibre's behaviour (rotate/pitch), which is equivalent.
- **Rationale**: keyboard parity with the drag gesture (Clarification 2) without forking
  MapLibre's keyboard handler.

## R5 - Hand rotation and tilt outside following, 3D only

- **Decision**: A pure `cameraControlPlan(view, following)` returns which MapLibre handlers and
  options are on; `applyCameraControls(map, plan)` applies it whenever the view or follow state
  changes. In 2D: today's set (no rotate, no pitch). In 3D: `dragRotate`, `touchPitch`,
  touch/keyboard rotation on; `dragPan` on when not following.
- **Max pitch**: keep MapLibre's default `maxPitch` 60° (FR-002 floor). It keeps tile counts and
  frame times within the Constitution VI targets on phones and the horizon below the screen
  top at follow zooms.
- **Alternatives considered**: higher ceiling (70-85°): more tiles towards the horizon on the
  Pi-served phone target, little gain at the zooms Santa is followed at.

## R6 - Chase view ("Behind Santa") smoothing

- **Decision**: Each frame the follow controller steps the bearing towards Santa's
  `headingDeg` (from `@santa/core`) with `stepBearing(current, target, dtMs)`: shortest way
  round, step = min(|diff|, max(|diff| × 4/s, 2°/s) × dt) capped at 120°/s. A 180° course change
  is within 5° in about 1.7 s (SC-003). While Santa is at the North Pole (`pre-departure`,
  `returned`) the target is the current bearing (no spin).
- **Hand turn ends chase**: MapLibre `rotatestart` with `originalEvent` (right-drag, Ctrl-drag,
  two-finger twist, Shift+arrows) ends it at once; these are deliberate turns and MapLibre's
  twist already has its own threshold. The orbit handler ignores horizontal movement while
  chasing until it adds up to 3° (Clarification 3), then ends chase and applies the turn. Our own
  `jumpTo` calls carry no `originalEvent`, so they never end it.
- **Low quality / reduced motion**: the same rate limit applies; no extra animation.

## R7 - Compass control

- **Decision**: An own React `CompassButton` rendered by `MapView` while the globe is shown,
  listening to the map's `rotate`/`pitch` events to turn its needle. Activating it asks the
  follow controller for a reset when following (bearing → 0 and pitch → 50° stepped per frame,
  like the chase view, so the per-frame `jumpTo` does not cut an `easeTo`), or calls
  `easeTo({ bearing: 0, pitch: 0 })` when not following (`duration: 0` in low quality). It also
  ends the chase view (FR-011).
- **Rationale**: MapLibre's `NavigationControl` compass always resets to pitch 0 (or keeps the
  pitch), not to the follow tilt, and its `easeTo` would be interrupted by follow.

## R8 - View switch

- **Decision**: `applyView` resets bearing as well as pitch on a view switch
  (`resetCamera` replaces `resetPitch`), so 2D is north-up and 3D starts north-up and flat
  (FR-013). The follow controller detects "following started" (off→on, mercator→globe while on,
  first frame) and applies the follow tilt and close-up zoom only then (FR-006).

## R9 - Review findings folded into the design (2026-12-06)

- **Eases while following**: the per-frame `jumpTo` interrupts eases, so keyboard `+`/`-`,
  Shift + arrows and box zoom were cut after one frame. The follow controller now skips its
  re-centre (and the chase/reset steps) while `map.isMoving()`, except on the frame following
  starts; Santa is caught up on the next frame.
- **Double-click zoom** eases around the pointer, which would slide Santa off-centre and snap
  him back. While following on the globe MapLibre's `doubleClickZoom` is off and the orbit
  handler zooms by ±1 at the centre instead (Shift zooms out).
- **Tap-then-drag zoom** (touch): a press within MapLibre's 500 ms / 30 px of a short tap is left
  to MapLibre and does not orbit.
- **Double-tap zoom** (touch) is part of MapLibre's `doubleClickZoom` too, so it is off while
  following; the orbit handler zooms in at the centre on a double-tap (a second short tap within
  500 ms / 30 px) and ignores the `dblclick` a browser may derive from it.
- **Frame gaps**: the frame time used for chase and reset stepping is capped at 100 ms, so the
  view never jumps after a hidden tab (FR-010).
- **Narrow phones**: below 400 px wide, "Behind Santa" shows "Behind" (accessible name unchanged)
  to fit beside My location and About.
