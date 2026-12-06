# Data Model: Free Camera on the Globe

## View Preferences (`@santa/core`, persisted in `localStorage`)

| Field | Type | Default | Change |
| --- | --- | --- | --- |
| view | `'2d' \| '3d'` | `'2d'` | unchanged |
| follow | boolean | `true` | unchanged |
| basemap | `'night' \| 'satellite'` | `'night'` | unchanged |
| **chase** | boolean | `false` | **new** (FR-012) |
| areaStopId | string? | - | unchanged |

Parsing stays field by field: a missing or non-boolean `chase` falls back to `false`; old stored
preferences keep working (same storage key). On restore, `chase: true` with `follow: false` is
normalised to `chase: false` (chase implies following).

## App store (`apps/web/src/app/store.ts`)

- `chase: boolean` + `setChase(on)`.
- Invariants:
  - `setChase(true)` also sets `follow = true`.
  - `setFollow(false)` also sets `chase = false`.
  - Both persist.
- The view switch does not touch `chase`; in 2D it has no effect and its toggle is hidden.

## Camera view (MapLibre map state, not stored)

- `bearing` (deg, -180..180), `pitch` (deg, 0..60), `zoom`, `center`.
- Owned by the visitor while following in 3D, except:
  - `center` is set to Santa each frame;
  - on **follow start**: `pitch = 50` (FOLLOW_PITCH_3D) and `zoom = max(zoom, 4)`;
  - in the **chase view**: `bearing` steps towards Santa's `headingDeg`;
  - during a **compass reset while following**: `bearing` steps to 0 and `pitch` to 50.

## Follow controller state (in memory)

| State | Meaning |
| --- | --- |
| `wasFollowing`, `lastProjection` | detect follow start (off→on, mercator→globe while on) |
| `zoomBeforeCloseUp` | given back when following continues in 2D (specs/003 SC-006); cleared by any user zoom |
| `lastFrameMs` | frame delta for chase / reset stepping |
| `resetTarget` | pending compass reset (bearing 0, pitch 50) or none; cleared by a user gesture |

## Camera control plan (pure)

`cameraControlPlan(view, following)`:

| view / following | dragPan | dragRotate | touchPitch | touch rotate | keyboard rotate | zoom around | double-click zoom | orbit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2d / any | on | off | off | off | off | pointer | on (MapLibre) | off |
| 3d / off | on | on | on | on | on | pointer | on (MapLibre) | off |
| 3d / on | off | on | on | on | on | center | at centre (orbit handler, research R9) | on |
