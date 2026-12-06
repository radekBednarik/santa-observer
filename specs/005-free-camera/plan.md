# Implementation Plan: Free Camera on the Globe

**Branch**: `005-free-camera` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-free-camera/spec.md`

## Summary

Unlock hand rotation and tilt on the 3D globe and let the visitor steer the camera while
Following Santa. Follow keeps re-centring every frame but no longer re-applies the tilt, so the
visitor's bearing, pitch and zoom stick (research R1). While following on the globe, a left /
one-finger drag orbits around Santa through a small own Pointer Events handler (R2), zoom is
centred (R3) and the arrow keys orbit (R4). A pure camera-control plan switches MapLibre's
handlers per view and follow state (R5); 2D is unchanged. A "Behind Santa" chase toggle steps
the bearing towards Santa's heading with a rate limit (R6), and an own compass button resets to
north-up (R7). The new `chase` choice joins the persisted view preferences.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 for tooling

**Primary Dependencies**: existing React 19, Vite 8, MapLibre GL JS 6.20, zustand. **No new
dependencies.**

**Storage**: `localStorage` view preferences (existing key, one new field `chase`)

**Testing**: Vitest (prefs parsing, store invariants, follow controller, orbit deltas and
handler, bearing stepping, camera control plan), Playwright e2e on the composed stack (orbit
while following, chase, compass, 2D unchanged)

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; Nginx container on
Raspberry Pi 5 (arm64)

**Project Type**: web application (pnpm/Turborepo monorepo: `apps/web`, `packages/*`)

**Performance Goals**: 60 fps laptop / ≥ 30 fps mid-range phone while orbiting and chasing
(SC-007); no per-frame allocations beyond today's `jumpTo`

**Constraints**: max pitch 60° (MapLibre default, R5); 2D behaviour byte-for-byte as today
(SC-006); no gesture ends following on the globe (FR-004)

**Scale/Scope**: 3 new web modules (`orbit.ts`, `camera.ts`, `cameraControls.ts`), 2 new
controls, 1 preference field, follow controller rework

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Status | Notes |
| --- | --- | --- |
| I. Deterministic simulation | Pass | Simulation untouched; the chase view reads the existing `headingDeg`. |
| II. 2D/3D parity | Pass (recorded exclusion) | The journey shown is identical; only the globe's camera steering changes. Spec FR-014 records why 2D keeps a flat north-up map. Follow mode and time survive view switches as before. |
| III. Test-first on critical paths | Pass | TDD for prefs parsing, store invariants (view/follow state), follow controller, bearing stepping, orbit deltas and camera plan. Compass needle and CSS are styling. One e2e spec covers orbit, chase and compass. |
| IV. Maintained, secure deps | Pass | No new dependency. |
| V. Pi, container-first | Pass | Browser-only change; no config or service change. |
| VI. Simplicity, modern browsers | Pass | Pointer Events and capture listeners are supported in all target browsers; two small own handlers instead of forking MapLibre's. |

Post-design re-check: Pass (no violations; Complexity Tracking empty).

## Key Design Decisions

1. **Follow controller rework** (`follow.ts`, R1, R6, R8):
   - User camera events and wheel stop following **only in mercator**.
   - **Follow start** (off→on, mercator→globe while on, first frame on) on the globe applies
     `pitch: FOLLOW_PITCH_3D` and the close-up zoom; later frames `jumpTo({ center })` only.
   - In the chase view the frame also passes `bearing: stepBearing(current, heading, dt)`.
   - `resetView()` sets a target (bearing 0, pitch 50) stepped per frame until reached; any user
     gesture clears it.
   - A user zoom (zoomstart with `originalEvent`, wheel) clears `zoomBeforeCloseUp`.
   - Hand rotation (`rotatestart` with `originalEvent`) calls `onHandTurn()` → `setChase(false)`.
2. **Bearing math** (`camera.ts`, pure): `bearingDiff(a, b)` (shortest signed), `stepBearing`,
   `stepToward` for pitch; constants `CHASE_GAIN_PER_S = 4`, `CHASE_MIN_DEG_PER_S = 2`,
   `CHASE_MAX_DEG_PER_S = 120`, `CHASE_BREAK_DEG = 3`.
3. **Orbit** (`orbit.ts`): pure `orbitDelta(dx, dy)` and `orbitKey(key)`; `createOrbitHandler`
   binds pointer and capture-phase keydown on the canvas container, active when
   `isActive()` (globe and following). While `isChasing()`, horizontal turn accumulates and only
   past `CHASE_BREAK_DEG` it calls `onHandTurn()` and applies. Calls `setPointerCapture` and
   cancels on a second pointer.
4. **Camera control plan** (`cameraControls.ts`): pure `cameraControlPlan(view, following)` and
   `applyCameraControls(map, plan)`. `useMaplibre` keeps today's flat defaults at creation;
   `MapView` applies the plan whenever the shown view or `follow` changes.
5. **View switch** (`projection.ts`): `resetPitch` becomes `resetCamera` (pitch 0 and bearing 0).
6. **Store / prefs**: `chase` in `ViewPreferences` (parse, serialize, default false); store
   `chase`, `setChase` with the invariants in data-model.md; restored in `ready()`.
7. **UI**: `ChaseButton` (beside Follow, only when `view === '3d'`), `CompassButton` (rendered by
   `MapView` while the shown view is 3D, needle via map `rotate` event, click → follow
   `resetView()` or `easeTo`). Test hooks `__SANTA_MAP_BEARING__`, `__SANTA_MAP_CENTER__`.

## Project Structure

### Documentation (this feature)

```text
specs/005-free-camera/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/camera-and-ui.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/santa-core/src/prefs/prefs.ts(+test)     # chase field
apps/web/src/map/camera.ts(+test)                 # bearing / pitch stepping (new)
apps/web/src/map/orbit.ts(+test)                  # orbit handler (new)
apps/web/src/map/cameraControls.ts(+test)         # handler plan per view/follow (new)
apps/web/src/map/follow.ts(+test)                 # start detection, chase, reset, 3D no-stop
apps/web/src/map/projection.ts(+test)             # resetCamera
apps/web/src/map/MapView.tsx                      # wire plan, orbit, compass, test hooks
apps/web/src/map/CompassButton.tsx                # new control
apps/web/src/app/store.ts(+test)                  # chase state
apps/web/src/panels/ChaseButton.tsx(+test)        # new control
apps/web/src/panels/FollowButton.tsx              # doc comment
apps/web/src/app/Main.tsx, styles/app.css         # mount + position controls
apps/web/e2e/free-camera.spec.ts (new), follow.spec.ts (3D gesture cases updated)
```

**Structure Decision**: existing monorepo layout; preference parsing stays in `@santa/core`,
camera steering in `apps/web/src/map`.

## Complexity Tracking

No violations.
