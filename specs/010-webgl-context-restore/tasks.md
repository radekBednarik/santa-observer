---
description: "Tasks: Santa Comes Back After the Browser Resets the Map's Graphics"
---

# Tasks: Santa Comes Back After the Browser Resets the Map's Graphics

**Input**: Design documents from `/specs/010-webgl-context-restore/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/map-lifecycle.md

**Tests**: Required (constitution Principle III). Unit tests first (must fail), then the e2e,
which forces a real loss and restore with `WEBGL_lose_context` and polls observable state.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new dependency or configuration.

## Phase 2: Foundational (blocks both stories)

- [X] T001 Unit tests in apps/web/src/map/useMaplibre.test.tsx (write first, must fail): extend the fake map so a test can emit events on the created instance; (a) after `style.load`, `styleReady` is true and `styleGeneration` is 1; (b) the map event `webglcontextlost` sets `styleReady` to false and keeps `map`; (c) a later `style.load` sets `styleReady` true and `styleGeneration` 2; (d) a new map after a config change starts with `styleGeneration` 0 until its `style.load`
- [X] T002 Implement in apps/web/src/map/useMaplibre.ts: add `styleGeneration: number` to `MaplibreState` (doc comment per contracts/map-lifecycle.md); replace `once('style.load')` with `on('style.load')` that sets `styleReady: true` and increments `styleGeneration`; `on('webglcontextlost')` sets `styleReady: false`; reset `styleGeneration` to 0 for a new map (both setState calls and the cleanup)

**Checkpoint**: T001 passes.

---

## Phase 3: User Story 1 - The 3D sleigh team comes back (Priority: P1) MVP

**Goal**: After a restore the 3D team is rebuilt; a loss is never a permanent model failure.

**Independent Test**: Globe with the 3D team; lose and restore the context; the team is shown and animated again, the flat picture hidden.

- [X] T003 [P] [US1] E2E test "the 3D team comes back after the graphics are restored" in apps/web/e2e/context-restore.spec.ts: `setJourneyTime('2026-12-24T22:27:30.000Z')`, open, switch to 3D, wait for `data-santa-model="ready"`; collect console errors; call `loseContext()` on `.maplibregl-canvas`'s `webgl2` context via `WEBGL_lose_context`; expect `data-journey-ready` to be removed and `data-santa-model="idle"`; run 1 s of the page clock and expect no "Frame update failed" console error; `restoreContext()`; expect `data-santa-model="ready"`, `data-santa-model-shown="true"`, `data-santa-icon="hidden"`, `data-model-animated="true"`, then the pose in `window.__SANTA_MODEL__` changes over 500 ms of page clock
- [X] T004 [US1] In apps/web/src/map/model/sleighLayer.ts remove the canvas `webglcontextlost` listener and `onContextLost` (MapLibre removes the layer on loss and `onRemove` frees GPU resources); update the comments that describe context loss
- [X] T005 [US1] In apps/web/src/map/MapView.tsx add an effect on `[map]` that listens to the map's `webglcontextlost` event: replace `modelRef.current` with a fresh `{ presentation: failed ? 'failed' : 'idle', layer: null }`, mirror `data-santa-model` on the container and delete `data-santa-model-shown` (do not touch the map: its style is gone); remove the listener on cleanup
- [X] T006 [US1] In apps/web/src/map/MapView.tsx take `styleGeneration` from `useMaplibre` and add it to the dependency arrays of the journey-attach effect and the view effect, so on rebuild the journey wiring re-attaches and `model.sync()` / `model.start()` build a new team

**Checkpoint**: T003 passes.

---

## Phase 4: User Story 2 - The rest of the map is as before (Priority: P2)

**Goal**: Everything the app adds to the map is re-applied after a restore, without a camera reset.

**Independent Test**: 2D with satellite; lose and restore; journey wiring, view, basemap, flat picture and moving Santa are back; switching to 3D shows the team.

- [X] T007 [P] [US2] E2E test "the journey wiring and settings come back after the graphics are restored" in apps/web/e2e/context-restore.spec.ts: open (2D), choose the satellite basemap through its existing control (as other specs do), wait for `data-journey-ready`; lose the context; expect `data-journey-ready` removed; restore; expect `data-journey-ready="true"`, `data-view="2d"`, `data-basemap="satellite"`, `data-santa-icon="visible"`, a `data-next-stop` value, and `window.__SANTA_RENDERED__` changing over 2 s of page clock; then switch to 3D and expect `data-santa-model="ready"`
- [X] T008 [US2] In apps/web/src/map/MapView.tsx add `styleGeneration` to the dependency arrays of the camera-controls, basemap, imagery-fade and "My location" highlight effects (the latter also needs it because the area source data must be re-set), so each re-applies on a rebuilt style; the view effect keeps `resetCamera: appliedViewRef.current !== view`, so no camera reset

**Checkpoint**: T003 and T007 pass.

---

## Phase 5: Polish & Cross-Cutting

- [X] T009 Run `pnpm verify` and `pnpm format:check` from the repository root; fix findings
- [X] T010 Run the existing e2e specs that cover the map wiring (sleigh-model, view-switch, basemap, follow, tab-return, context-restore) locally against the dev server in the Playwright container
- [X] T011 Independent reviewer sub-agent on the full diff (constitution workflow, at most 3 rounds); fix findings
- [ ] T012 Quickstart validation through CI (full e2e against the composed stack, arm64 image build) per specs/010-webgl-context-restore/quickstart.md

## Dependencies & Execution Order

- T001 before T002; T002 before T005-T008 (`styleGeneration` exists).
- US1: T003 (test) before T004-T006.
- US2: T007 (test) before T008; T008 after T006 (same file).
- Polish after both stories.

## Parallel Example

```text
T003 (context-restore.spec.ts) || T004 (sleighLayer.ts)
```

## Implementation Strategy

MVP is US1 (Santa visible again on the globe). US2 makes the rest of the map exact. Ship together.
