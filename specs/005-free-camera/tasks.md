# Tasks: Free Camera on the Globe

**Input**: Design documents from `specs/005-free-camera/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/camera-and-ui.md,
quickstart.md

**Tests**: Required by the constitution (Principle III) for critical paths: preference parsing,
store view/follow state, follow controller, bearing stepping, orbit deltas, camera control plan.
Button styling and CSS are not unit-tested; one e2e spec covers the user flows.

**Per-task loop (constitution)**: failing test first where listed, then lint/typecheck/tests,
then an independent reviewer sub-agent on the task diff (max 3 rounds).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new dependency or package (plan.md Technical Context).

## Phase 2: Foundational (blocking prerequisites)

- [X] T001 [P] Write failing tests, then add pure bearing/pitch math to new
      `apps/web/src/map/camera.ts` (+ `camera.test.ts`): `bearingDiff(from, to)` (shortest signed
      difference in (-180, 180]), `stepBearing(current, target, dtMs)` (step = min(|diff|,
      clamp(|diff| × `CHASE_GAIN_PER_S` (4), `CHASE_MIN_DEG_PER_S` (2), `CHASE_MAX_DEG_PER_S`
      (120)) × dt), result wrapped to (-180, 180]), `stepToward(current, target, dtMs, rate)` for
      pitch, and `CHASE_BREAK_DEG = 3`. Tests: short way round across ±180, never overshoots, a
      180° change is within 5° after 2 s of 60 fps steps (SC-003), dt 0 is a no-op
- [X] T002 [P] Write failing tests, then add pure `cameraControlPlan(view, following)` and
      `applyCameraControls(map, plan)` in new `apps/web/src/map/cameraControls.ts`
      (+ `cameraControls.test.ts`) exactly per the table in data-model.md "Camera control plan"
      (2d: dragPan on, dragRotate/touchPitch/touch rotate/keyboard rotate off, zoom around
      pointer, orbit off; 3d not following: all on, around pointer; 3d following: dragPan off,
      rotate/pitch on, `scrollZoom` and `touchZoomRotate` enabled with `{ around: 'center' }`,
      orbit on). `applyCameraControls` takes a narrow interface (`dragPan`, `dragRotate`,
      `touchPitch`, `touchZoomRotate`, `keyboard`, `scrollZoom` with enable/disable methods)
- [X] T003 [P] Change `applyView` in `apps/web/src/map/projection.ts` (+ `projection.test.ts`):
      option `resetPitch` → `resetCamera`, which sets pitch 0 **and** bearing 0 (FR-013); add
      `setBearing` to `ProjectionMap`; update the caller in `apps/web/src/map/MapView.tsx`

**Checkpoint**: pure camera helpers ready; app behaviour unchanged except a view switch also
resets bearing (still always 0 today).

## Phase 3: User Story 1 - Visitor looks around Santa while following him (P1) 🎯 MVP

**Goal**: while following on the globe, drag/keys orbit, zoom is centred, nothing ends
following, and the chosen angle sticks.

**Independent test**: globe + Follow on: drag sideways/up/down, wheel, arrows → bearing and
pitch change, Santa stays centred, `follow-button` stays `aria-pressed="true"`, angle kept.

- [X] T004 [US1] Write failing tests, then rework `createFollowController` in
      `apps/web/src/map/follow.ts` (+ `follow.test.ts`): user camera events and wheel stop
      following **only when the projection is mercator** (2D unchanged, FR-014); detect follow
      start (off→on, mercator→globe while on, first frame on) and only then apply
      `pitch: FOLLOW_PITCH_3D` and the close-up zoom; other globe frames `jumpTo({ center })`
      without pitch (FR-006); a user zoom on the globe (zoomstart with `originalEvent` or wheel)
      clears `zoomBeforeCloseUp`; keep the 2D home view and the 3D→2D zoom give-back
- [X] T005 [US1] Write failing tests, then create `apps/web/src/map/orbit.ts` (+ `orbit.test.ts`):
      pure `orbitDelta(dx, dy)` (0.5°/px bearing, -0.5°/px pitch), `orbitKey(key)` (ArrowLeft
      -15°, ArrowRight +15° bearing, ArrowUp +10°, ArrowDown -10° pitch, others null), and
      `createOrbitHandler({ target, map, isActive, isChasing, onHandTurn })` binding
      `pointerdown/move/up/cancel` (primary button / single touch; the orbit and
      `setPointerCapture` start only after > 3 px of movement so a tap still clicks a stop; a
      second pointer cancels) and a capture-phase `keydown` (arrows without Shift/Ctrl/Alt/Meta →
      `preventDefault` + `stopImmediatePropagation`) that apply `jumpTo({ bearing, pitch })`
      with pitch clamped to 0..`map.getMaxPitch()`; while `isChasing()` horizontal turn
      accumulates and is ignored until |sum| ≥ `CHASE_BREAK_DEG`, then `onHandTurn()` and the
      turn applies; `dispose()` removes listeners
- [X] T006 [US1] Wire in `apps/web/src/map/MapView.tsx`: create the orbit handler on
      `map.getCanvasContainer()` (`isActive` = globe shown and `follow`), apply
      `applyCameraControls(map, cameraControlPlan(shownView, follow))` whenever the shown view
      or `follow` changes, and expose `window.__SANTA_MAP_BEARING__` and
      `window.__SANTA_MAP_CENTER__` and `window.__SANTA_HEADING__` (Santa's `headingDeg`) each frame (contracts/camera-and-ui.md); declare them in the
      global window typings; set `touch-action: none` on the canvas container if not already
- [X] T007 [US1] Update `apps/web/e2e/follow.spec.ts`: replace "on the 3D globe, dragging and
      zooming stop following" with "on the 3D globe, dragging orbits and zooming keeps
      following"; keep the 2D cases unchanged (SC-006)
- [X] T008 [US1] New `apps/web/e2e/free-camera.spec.ts`: globe + follow; left-drag sideways
      changes `__SANTA_MAP_BEARING__`, drag up raises `__SANTA_MAP_PITCH__` (≤ 60), Santa stays
      centred (`__SANTA_MAP_CENTER__` ≈ `__SANTA_RENDERED__`), follow still pressed, bearing and
      pitch kept 2 s later; arrow keys on the focused map turn by 15°; wheel keeps following;
      a one-finger orbit via synthetic `pointerType: 'touch'` events works (FR-003..FR-006,
      SC-001, SC-002, SC-004)

**Checkpoint**: MVP: free camera while following on the globe.

## Phase 4: User Story 2 - Turn and tilt freely when not following (P2)

**Goal**: rotate/tilt by mouse, touch and keyboard with follow off; compass resets.

**Independent test**: globe + follow off: right-drag turns, compass needle turns, compass resets
to north-up flat; left drag pans.

- [X] T009 [US2] Write failing tests, then add `resetView()` to the follow controller in
      `apps/web/src/map/follow.ts` (+ test): while following, sets a target (bearing 0, pitch
      `FOLLOW_PITCH_3D`) stepped per frame with `stepBearing`/`stepToward` until reached; any
      user camera gesture clears it; returns false when not following so the caller eases
- [X] T010 [US2] Create `apps/web/src/map/CompassButton.tsx` (native `button`,
      `data-testid="compass-button"`, `aria-label="Reset view to north"`, needle rotated by
      `-bearing` from the map `rotate` event) rendered by `MapView` only while the shown view is
      3D; on activate: `setChase(false)` (US3 store; guard until T013 lands), then
      `follow.resetView()` or `map.easeTo({ bearing: 0, pitch: 0, duration: low quality ? 0 :
      default })`; style it in `apps/web/src/styles/app.css` (44 px target, near the view
      controls, not covered by notices)
- [X] T011 [US2] Extend `apps/web/e2e/free-camera.spec.ts`: follow off: right-drag changes
      bearing and pitch; Shift+ArrowLeft turns; plain left drag pans (center moves, bearing
      unchanged); compass resets bearing to 0 ±1 and pitch to 0 (SC-005); with follow on,
      compass returns to bearing 0 and pitch 50 ±1; compass and chase hidden in 2D

## Phase 5: User Story 3 - Behind Santa chase view (P3)

**Goal**: toggle that turns the camera with Santa's heading.

**Independent test**: globe: Behind Santa on → follow on, bearing converges to Santa's heading;
tilt keeps it; sideways drag past 3° ends it with follow still on.

- [X] T012 [P] [US3] Write failing tests, then add `chase: boolean` to `ViewPreferences` (default
      `false`; "a missing or non-boolean `chase` falls back to `false`"; serialization always
      writes `chase`) in `packages/santa-core/src/prefs/prefs.ts` (+ `prefs.test.ts`)
- [X] T013 [US3] Write failing tests, then add `chase` + `setChase` to
      `apps/web/src/app/store.ts` (+ `store.test.ts`): `setChase(true)` also sets
      `follow = true`; `setFollow(false)` also sets `chase = false`; both persist; `ready()`
      restores `chase` and normalises "`chase: true` with `follow: false` … to `chase: false`";
      view switches leave it untouched (depends on T012)
- [X] T014 [US3] Write failing tests, then add the chase view to the follow controller in
      `apps/web/src/map/follow.ts` (+ test): option `isChasing()`; on globe frames while chasing
      pass `bearing: stepBearing(map.getBearing(), state.headingDeg, dt)` (dt from injected
      `now()`), except at home phases (`pre-departure`, `returned`) where bearing is kept; a
      user rotation (`rotate` events with `originalEvent` since `rotatestart`) is summed and calls
      `onHandTurn()` only at ≥ `CHASE_BREAK_DEG` (smaller wobble is overridden by the chase
      bearing, FR-011); mercator ignores chase
- [X] T015 [US3] Create `apps/web/src/panels/ChaseButton.tsx` (+ `ChaseButton.test.tsx`):
      `button`, `aria-pressed={chase}`, label "Behind Santa", `data-testid="chase-button"`,
      toggles `setChase`; rendered only when `view === '3d'`; mount beside `FollowButton` in
      `apps/web/src/app/Main.tsx` and style in `apps/web/src/styles/app.css`; wire
      `isChasing`/`onHandTurn` (→ `setChase(false)`) into follow controller and orbit handler in
      `MapView.tsx`
- [X] T016 [US3] Extend `apps/web/e2e/free-camera.spec.ts`: chase on from follow off → follow
      pressed, bearing within 5° of Santa's heading within 2 s (`__SANTA_HEADING__`); tilt drag keeps chase;
      sideways drag ends chase with follow still pressed; Follow off ends chase; 3D → 2D → 3D resumes chase; reload
      keeps chase; chase button hidden in 2D

## Phase 6: Polish & Cross-Cutting

- [X] T017 [P] Update docs: `README.md` feature list / controls (orbit, compass, Behind Santa),
      doc comments in `apps/web/src/map/follow.ts`, `apps/web/src/map/useMaplibre.ts` (rotation
      no longer globally off) and `apps/web/src/panels/FollowButton.tsx`
- [X] T018 Run `pnpm format:check && pnpm verify && pnpm build` and the full e2e suite; walk
      through quickstart.md manual steps on a desktop and a mobile viewport, including
      two-finger twist/tilt; confirm `data-quality` stays `high` on a laptop while orbiting and
      chasing (SC-007) and record the result

## Dependencies & Execution Order

- Foundational: T001, T002, T003 in parallel.
- US1: T004 after T001; T005 after T001; T006 after T002, T004, T005; T007, T008 after T006.
- US2: T009 after T004; T010 after T009; T011 after T010.
- US3: T012 independent; T013 after T012; T014 after T004 + T013; T015 after T013 + T014;
  T016 after T015. T010's `setChase(false)` is completed once T013 lands.
- Polish after the stories.

## Parallel Example: Foundational

```text
T001 camera math   |  T002 camera control plan   |  T003 applyView resetCamera   |  T012 prefs chase
```

## Implementation Strategy

1. Foundational, then US1 (MVP: free camera while following), verify with T008.
2. US2 adds the compass and gestures outside following.
3. US3 adds the chase view and its preference.
4. Polish, full verification, then `/speckit-analyze`, `/speckit-converge`, PR.

## Verification notes (T018, 2026-12-06)

- `pnpm format:check && pnpm verify && pnpm build`: pass (audit: no known vulnerabilities).
- Full e2e suite on the composed stack (Chromium, software WebGL): pass, including
  `free-camera.spec.ts` (orbit, keys, one-finger touch via synthetic pointer events, compass,
  chase, 2D unchanged).
- Not verified here: SC-007 frame rate on a real laptop/phone GPU and two-finger twist/tilt on a
  physical touch screen (headless runs use software rendering and cannot produce real
  multi-touch). Both rely on MapLibre's built-in handlers plus one `jumpTo` per frame, as before
  this feature; to be checked by hand on devices.

## Phase 7: Convergence

- [X] T019 Update `specs/005-free-camera/data-model.md` (camera control plan: `doubleClickZoom` off while orbiting) and `specs/005-free-camera/contracts/camera-and-ui.md` (input rows for double-click / double-tap zoom at the centre while following; compass placement top right on large screens, row 3 right on phones) to match research R9 and `apps/web/src/styles/app.css` per plan: data-model camera control plan, T010 (unrequested, contradicts)
