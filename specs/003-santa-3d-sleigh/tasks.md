---
description: 'Task list for the 3D sleigh team on the globe'
---

# Tasks: 3D Santa, Sleigh and Reindeer on the Globe

**Input**: Design documents from `specs/003-santa-3d-sleigh/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md,
assets.md

**Tests**: Included. Constitution III requires TDD for critical maths and view-switching state,
and an e2e check on the deployed stack. Rendering by three.js/MapLibre itself is not unit-tested.

**Per-task loop (constitution)**: failing test first where a test is listed, then code; run
`pnpm verify` (lint, typecheck, tests, audit); independent reviewer sub-agent on the task diff;
at most 3 review rounds.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)

## Phase 1: Setup

- [X] T001 Add `three@~0.187.0` to `dependencies` and `@types/three@~0.187.0` to `devDependencies` in apps/web/package.json; run `pnpm install`; confirm `pnpm audit --audit-level=critical` passes and the lockfile is updated (pnpm-lock.yaml)
- [X] T002 [P] Declare `*.glb?url` imports resolve to `string` (Vite already types `?url`; verify with `tsc --noEmit`) and make sure `.glb` files under apps/web/src/map/model/assets/ are emitted to `assets/` with a hash by `vite build` (apps/web/vite.config.ts only if needed)
- [X] T003 [P] Serve `.glb` as `model/gltf-binary` and gzip it: add the MIME type in docker/nginx/nginx.conf (a `types { model/gltf-binary glb; }` block next to the existing `mime.types` include) and add `model/gltf-binary` to `gzip_types` in docker/nginx/default.conf.template

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Pure, tested building blocks used by every story.

- [X] T004 [P] Write failing tests, then implement asset credits in apps/web/src/map/model/credits.ts (`ASSET_CREDITS: readonly AssetCredit[]` with `id`, `file`, `title`, `author`, `sourceUrl`, `licence`, `changes`; `licence` is `'CC0 1.0'` or `'Project-made'`; `sourceUrl` starts with `https://`) and apps/web/src/map/model/credits.test.ts: every `.glb` in apps/web/src/map/model/assets/ has exactly one credit and vice versa, every file is listed in assets/CREDITS.md, and the `.glb` files total ≤ 1 048 576 bytes (FR-013, FR-014, SC-004, SC-007)
- [X] T005 [P] Write failing tests, then implement the presentation state machine in apps/web/src/map/model/presentation.ts (+ presentation.test.ts): states `idle | loading | ready | failed`; events `show3d`, `loaded`, `failed`; `failed` is terminal; `santaIconVisible(state, view)` is false only for `ready` in `3d` (FR-006, FR-011, data-model.md "ModelPresentation")

**Checkpoint**: credits and state machine tested; no UI change yet.

---

## Phase 3: User Story 1 - 3D sleigh team on the globe (Priority: P1) 🎯 MVP

**Goal**: In 3D, Santa is drawn as the 3D team (sleigh, Santa, 8 reindeer in 4 pairs, Rudolph
with a glowing red nose in front) at his position, facing his heading, growing with zoom; 2D
unchanged.

**Independent Test**: With an injected journey time, open 3D; `data-santa-model="ready"`, the
model's projected point matches Santa, the flat icon layer is hidden in 3D and shown in 2D.

### Tests and pure modules for User Story 1

- [X] T006 [P] [US1] Write failing tests, then implement placement maths in apps/web/src/map/model/placement.ts (+ placement.test.ts): `surfaceFrame(lng, lat)` → unit-sphere point and east/north/up vectors (MapLibre convention `x = sin(lng)·cos(lat)`, `y = sin(lat)`, `z = cos(lng)·cos(lat)`); `globeModelMatrix(lng, lat, headingDeg, scale, altitude)` and `mercatorModelMatrix(...)` mapping model space (+Z forward, +Y up, +X right) so forward points along the compass heading; `blendMatrices(globeClip, mercatorClip, transition)`; `isAboveHorizon(point, clippingPlane)`. Tests: heading 0/90/180/270 at the equator and mid-latitudes, both poles (no NaN, orthonormal frame), date-line continuity (lng 179.9 vs −179.9), blend endpoints and midpoint, horizon true/false (FR-003, FR-015, FR-016, research R1, R5)
- [X] T007 [P] [US1] Write failing tests, then implement the size formula in apps/web/src/map/model/size.ts (+ size.test.ts): `sizePx(zoom, viewport)` = `clamp(48 · 2^(0.6 · (zoom − 1.4)), 48, min(w, h) / 5)`; `pxToGlobeUnits(px, zoom, centerLat)` = `px / (512 · 2^zoom · cos(centerLat) / (2π))`; `pxToMercatorUnits(px, zoom)` = `px / (512 · 2^zoom)`; tests: ≥ 48 at zoom 1.4, monotonic growth, cap respected on small and large viewports (FR-004, research R4)
- [X] T008 [P] [US1] Write failing tests, then implement the team layout in apps/web/src/map/model/layout.ts (+ layout.test.ts): `teamLayout()` returns sleigh, Santa (yaw −90° since santa.glb faces +X), 9 reindeer placements (index 0 Rudolph at `x = 0` ahead of all others; indices 1..8 in 4 pairs sharing Z with opposite X; all ahead of the sleigh) and `noseOffset`, in team units where the whole team is 1.0 long; uses the source sizes in specs/003-santa-3d-sleigh/assets.md (data-model.md "TeamLayout", FR-001)
- [X] T009 [US1] Implement the lazy three.js custom layer in apps/web/src/map/model/sleighLayer.ts: `createSleighLayer({ getState, getQuality, onLoaded, onFailed, debugTarget })` returning a MapLibre `CustomLayerInterface` (`id: 'santa-model'`, `renderingMode: '3d'`); `onAdd` creates a `WebGLRenderer` on MapLibre's canvas/context (`autoClear = false`), loads `sleigh.glb`, `reindeer.glb`, `santa.glb` (Vite `?url` imports) with `GLTFLoader`, assembles the team from `teamLayout()` using `SkeletonUtils.clone` for the 9 reindeer and adds Rudolph's nose (unlit red sphere + additive glow sprite); `render(gl, args)` reads Santa's position/heading from the shared `JourneyState`, computes size (T007) and the blended model-to-clip matrix (T006) from `args.defaultProjectionData`, skips drawing behind the horizon, clears depth, calls `renderer.resetState()` and draws; sets `window.__SANTA_MODEL__` and `data-santa-model-shown` (contracts/ui-and-assets.md); any load or first-draw error, and a `webglcontextlost` event on the map canvas, calls `onFailed` once and stops drawing, so the flat picture returns (spec Edge Cases: context loss); the layer adds no pointer handlers, so clicks reach stops and the map as before (FR-001..FR-004, FR-012, FR-015..FR-017)
- [X] T010 [US1] Wire the model into apps/web/src/map/MapView.tsx: on the first time the shown view is `3d` (after `applyView`), dispatch `show3d`, `import('./model/sleighLayer.ts')`, add the layer on top; on `loaded`/`failed` update the presentation state; set `data-santa-model` on the map container; toggle the `santa` symbol layer visibility from `santaIconVisible(state, view)` (helper `setSantaIconVisible(map, visible)` in apps/web/src/map/layers.ts); call `map.triggerRepaint()` each ticker frame while the model is shown; never request the chunk or `.glb` in 2D (FR-005, FR-006, FR-011)
- [X] T011 [US1] Show the 3D model credits in apps/web/src/panels/About.tsx from `ASSET_CREDITS` (title, author linked to `sourceUrl` with the existing `ExternalLink`, licence, changes) and extend apps/web/src/panels/About.test.tsx to check every credit is listed (FR-014, contracts/ui-and-assets.md "About dialog")
- [X] T012 [US1] Visual check: run the app (`pnpm dev` or Playwright screenshot of the 3D view with an injected mid-journey time) and confirm the team faces the direction of travel, Rudolph leads with a visible red nose, Santa sits in the sleigh and nothing is upside down or inside the globe; adjust axis/yaw constants in apps/web/src/map/model/layout.ts and placement tests if any asset's facing differs from specs/003-santa-3d-sleigh/assets.md; save the screenshot as the stand-in for SC-002 (Rudolph and his nose identifiable)
- [X] T013 [US1] Add apps/web/e2e/sleigh-model.spec.ts (US1 part): in 3D with a fixed preview time, `data-santa-model` becomes `ready`, `window.__SANTA_MODEL__` lng/lat match `window.__SANTA_STATE__` and its heading matches within 10° (SC-001), and the `santa` icon layer is hidden; zooming in makes `__SANTA_MODEL__.sizePx` larger (FR-004); every `.glb` request URL starts with the app's base URL (FR-013); clicking a stop in 3D with the model `ready` still selects it (FR-017); switching to 2D shows the icon and no model; a fresh page in 2D makes no `.glb` request (SC-004, SC-006)

**Checkpoint**: MVP – the 3D team is visible and correctly placed; 2D unchanged.

---

## Phase 4: User Story 2 - Following Santa shows the team in perspective (Priority: P2)

**Goal**: Follow Santa in 3D tilts the camera to 50°; gestures stop following and keep the tilt;
2D and view switches reset pitch to 0; bearing never changes.

**Independent Test**: In 3D with following on, pitch is 50; a drag stops following and pitch stays
50; switching to 2D gives pitch 0.

- [X] T014 [P] [US2] Write failing tests in apps/web/src/map/follow.test.ts, then implement in apps/web/src/map/follow.ts: `FOLLOW_PITCH_3D = 50`; while following, `jumpTo` includes `pitch: 50` on the globe and `pitch: 0` in mercator; no `bearing` is ever passed; user camera events still stop following; after stopping, no further `jumpTo` (FR-007, FR-008, research R8)
- [X] T015 [P] [US2] Write failing tests in apps/web/src/map/projection.test.ts, then implement in apps/web/src/map/projection.ts: `applyView` resets pitch to 0 (`setPitch(0)` on the `ProjectionMap` interface) for both views, so 3D without following and 2D are untilted (FR-007)
- [X] T016 [US2] Expose `window.__SANTA_MAP_PITCH__` after each follow update and view switch in apps/web/src/map/MapView.tsx (contracts/ui-and-assets.md) and extend apps/web/e2e/sleigh-model.spec.ts: follow in 3D → pitch ≈ 50; drag → following off, pitch stays ≈ 50; switch to 2D → pitch 0; back to 3D without following → pitch 0

**Checkpoint**: US1 + US2 work together.

---

## Phase 5: User Story 3 - Animation and fallbacks (Priority: P3)

**Goal**: Animated in high quality, still in low quality; flat picture while loading or after a
failure.

**Independent Test**: Two frames apart: `pose` differs in high quality, equal and 0 under reduced
motion; blocking `.glb` requests gives `failed` and the icon stays visible.

- [X] T017 [P] [US3] Write failing tests, then implement apps/web/src/map/model/animation.ts (+ animation.test.ts): `animationFrame(quality, tMs)` → high: `clipTime = tMs / 1000`, `bob = 0.04 · sin(2π · tMs / 1600)`, `noseGlow = 0.825 + 0.175 · sin(2π · tMs / 1200)`; low: `clipTime = 0`, `bob = 0`, `noseGlow = 1` (FR-009, FR-010, data-model.md "AnimationFrame")
- [X] T018 [US3] Use `animationFrame` in apps/web/src/map/model/sleighLayer.ts: drive one `AnimationMixer` per reindeer clone with the `Gallop` clip (pairs phase-shifted), sleigh/Santa bob, nose glow opacity/scale; read quality each frame (switch takes effect without reloading); set `data-model-animated` and `__SANTA_MODEL__.pose`; request repaint only while animated (FR-009, FR-010)
- [X] T019 [US3] Extend apps/web/e2e/sleigh-model.spec.ts: with `reducedMotion: 'reduce'` the model is `ready`, `data-model-animated="false"` and `pose` stays 0 across frames; in high quality `pose` advances; with `page.route('**/*.glb', abort)` the state becomes `failed`, the icon is visible at Santa's position and no blocking notice appears (FR-010..FR-012, SC-005)

**Checkpoint**: all stories complete.

---

## Phase 6: Polish & Cross-Cutting

- [X] T020 [P] Check the build output: `pnpm build` emits a separate chunk for the sleigh layer and the three `.glb` files under `assets/`; the main entry chunk does not contain three.js (grep the entry for `WebGLRenderer`) (FR-011, SC-004)
- [X] T021 [P] Update README.md: mention the 3D sleigh team, the credits location (apps/web/src/map/model/assets/CREDITS.md) and the 1 MB budget test
- [X] T022 Run the full gate locally: `pnpm format:check`, `pnpm verify`, `pnpm build`, `docker compose up -d --build --wait`, `pnpm e2e`, and the arm64 image build (`pnpm build:arm64`) if Docker buildx/QEMU is available; fix any failure
- [X] T023 Performance (SC-003, Constitution VI): extend apps/web/e2e/sleigh-model.spec.ts so that, in Chromium with the animated model shown for longer than one quality window (fake clock fast-forwarded), `data-quality` stays `high` (the monitor switches to `low` below 24 fps); record a manual frame-rate check (laptop and a mid-range phone, 3D, following) in specs/003-santa-3d-sleigh/quickstart.md – _Done as an opt-in real-time test (`E2E_PERF=1`; a fake clock cannot measure frame rate), passing locally in software WebGL. The real phone/laptop check could not be run autonomously and is recorded as a follow-up in quickstart.md §5._
- [X] T024 Validate quickstart.md steps 1-4 against the running stack and update specs/003-santa-3d-sleigh/quickstart.md if anything differs

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 (Phase 3) → US2 and US3 (Phases 4 and 5, independent of each other)
  → Polish.
- Within US1: T006, T007, T008 in parallel → T009 → T010 → T011 (independent of T009/T010, may
  run in parallel with them) → T012 → T013.
- US2 needs only the existing follow/projection code; it can run before or after US1, but its
  value (seeing the model in perspective) shows with US1.
- US3: T017 in parallel with anything; T018 after T009; T019 after T018 and T013.

## Parallel Examples

- Phase 2: T004 and T005 together.
- US1: T006, T007, T008 together (different files).
- US2: T014 and T015 together.

## Implementation Strategy

1. MVP = Phases 1-3 (US1): the model is visible and correctly placed in 3D, 2D unchanged.
2. Add US2 (follow tilt) and US3 (animation and fallbacks).
3. Polish, full gate, PR.

## Phase 7: Convergence

- [X] T025 Restore the visitor's zoom when following continues from 3D into 2D: remember the zoom the 3D follow close-up (`FOLLOW_MIN_ZOOM_3D`) replaced, jump back to it on the first mercator follow update, and forget it once a visitor gesture stops following (apps/web/src/map/follow.ts, follow.test.ts) per SC-006 (partial)
