# Data Model: 3D Santa, Sleigh and Reindeer on the Globe

**Feature**: `003-santa-3d-sleigh` | **Plan**: [plan.md](./plan.md)

No route data, journey state or server data changes. All entities below are client-side,
presentation-only values derived from the shared `JourneyState` (`@santa/core`) and the map
camera. None of them feeds back into the simulation (Constitution I).

## ModelAsset

One CC0 (or project-made) file shipped with the app.

| Field       | Type                              | Rules                                              |
| ----------- | --------------------------------- | -------------------------------------------------- |
| `id`        | `'sleigh' \| 'reindeer' \| 'santa'` | Unique.                                         |
| `url`       | string                            | Vite `?url` import; served under the base path.    |
| `bytes`     | number                            | Sum over all assets ≤ 1 048 576 (FR-013, SC-004).   |
| `credit`    | `AssetCredit`                     | Required for every asset (FR-014, SC-007).          |

## AssetCredit

| Field        | Type   | Rules                                                          |
| ------------ | ------ | -------------------------------------------------------------- |
| `file`       | string | File name in `apps/web/src/map/model/assets/`, or `-` for project-made pieces. |
| `title`      | string | Non-empty.                                                     |
| `author`     | string | Non-empty ("Santa Observer" for project-made pieces).          |
| `sourceUrl`  | string | `https://` URL of the source page.                             |
| `licence`    | string | `'CC0 1.0'` or `'Project-made'`; anything else is rejected.    |
| `changes`    | string | What was changed (recoloured, simplified, …); may be empty.    |

Shown in the About dialog (FR-014). Mirrored in `apps/web/src/map/model/assets/CREDITS.md`.

## TeamLayout

Pure function of the assets' source geometry (assets.md). Model space: **+Z is forward**
(direction of travel), **+Y is up**, and so **+X is the team's left** (right-handed). The whole
team, from the back of the sleigh to Rudolph's nose, is 1.0 long and centred on the origin, which
is Santa's position on the map.

| Field          | Type                         | Rules                                                     |
| -------------- | ---------------------------- | --------------------------------------------------------- |
| `sleigh`       | `Placement`                  | At the back (most negative Z).                            |
| `santa`        | `Placement`                  | Seated inside the sleigh's bounds.                        |
| `reindeer`     | `Placement[]` (length 9)     | Index 0 is Rudolph; 1..8 form 4 pairs (left/right X).     |
| `noseOffset`   | `[x, y, z]`                  | Relative to Rudolph; the glowing nose sphere sits there.  |

Validation: exactly 9 reindeer; Rudolph is ahead (larger Z) of every other reindeer and centred
(`x = 0`); each pair shares Z and has opposite X; all reindeer are ahead of the sleigh.

`Placement = { position: [x, y, z], scale: number, yawRad: number }`.

## ModelPlacement (per frame)

Derived by `placementMatrix(...)` from:

| Input          | Source                                   | Notes                                     |
| -------------- | ---------------------------------------- | ----------------------------------------- |
| `lng`, `lat`   | `JourneyState.position`                  | Unclamped (globe); no view-side maths.    |
| `headingDeg`   | `JourneyState.headingDeg`                | Compass, clockwise from north.            |
| `zoom`         | map camera                               | For size.                                 |
| `centerLat`    | map camera                               | Globe radius in pixels.                   |
| `viewport`     | map canvas CSS size                      | For the size cap.                         |
| projection     | `defaultProjectionData` from MapLibre    | `mainMatrix`, `fallbackMatrix`, `projectionTransition`, `clippingPlane`, variant. |

Outputs: `sizePx`, `altitude` (0.15 × model length), `visible` (horizon test), and the
model-to-clip `matrix` (16 float64 values).

## AnimationFrame (per frame)

`animationFrame(quality, tMs)` → `{ clipTime: number, bob: number, noseGlow: number }`.

| Quality | `clipTime`       | `bob` (× length)                    | `noseGlow`                       |
| ------- | ---------------- | ----------------------------------- | -------------------------------- |
| `high`  | `tMs / 1000`     | `0.04 · sin(2π · tMs / 1600)`        | `0.825 + 0.175 · sin(2π · tMs / 1200)` (0.65..1.0) |
| `low`   | `0`              | `0`                                 | `1`                              |

## ModelPresentation (state machine)

```text
idle ──(3D view first shown)──▶ loading ──(assets parsed, first frame drawn)──▶ ready
                                   │
                                   └──(fetch/parse/draw error)──▶ failed   (terminal for the session)
```

| State     | 3D view shows                 | 2D view shows   | `data-santa-model` |
| --------- | ----------------------------- | --------------- | ------------------ |
| `idle`    | flat sleigh picture           | flat picture    | `idle`             |
| `loading` | flat sleigh picture           | flat picture    | `loading`          |
| `ready`   | 3D model (flat picture hidden)| flat picture    | `ready`            |
| `failed`  | flat sleigh picture           | flat picture    | `failed`           |

Rules: exactly one Santa representation is visible at any time (FR-006). Leaving 3D never
unloads the model; going back to 3D shows it again without a new download.

## FollowCamera

| Projection | Following | Pitch applied by the app                      |
| ---------- | --------- | --------------------------------------------- |
| globe      | on        | `FOLLOW_PITCH_3D = 50` on every follow update; zoom raised to at least `FOLLOW_MIN_ZOOM_3D = 4` |
| globe      | off       | none (stays as last set)                      |
| mercator   | any       | `0` (as today)                                |

Applying a view (2D↔3D switch) resets pitch to 0. Bearing is never changed.
