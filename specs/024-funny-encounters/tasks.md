---
description: 'Task list for Funny Encounters on the Way'
---

# Tasks: Funny Encounters on the Way

**Input**: Design documents from `specs/024-funny-encounters/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/encounters.md

**Tests**: TDD on critical paths (Constitution III): planner, core state, poses, zoom, cues, text.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Read specs/016 refreshment code paths (packages/santa-core/src/refreshment/,
      apps/web/src/map/model/refreshmentScene.ts, apps/web/src/map/refreshmentLayers.ts) as the
      template; no code change

## Phase 2: Foundational (blocking)

- [X] T002 Write failing tests for encounter phases in
      packages/santa-core/src/encounter/phases.test.ts: `ENCOUNTER_PHASES` arrive 30 / act 60 /
      leave 30, `ENCOUNTER_SECONDS` 120, `encounterPhaseAt(elapsedS)` clamps
- [X] T003 Implement packages/santa-core/src/encounter/phases.ts with `ENCOUNTER_KINDS`
      (jets, ufo, parallel, stork, station, geese, balloons)
- [X] T004 Add `EncounterSchema` (id `^en-[0-9]{2}-[a-z]+$`, kind picklist, leg integer ≥ 1, at in
      (0, 1), durationSeconds 120, caption integer ≥ 0, place non-empty) and optional
      `encounters` to `RouteSchema` in packages/santa-core/src/route/schema.ts; cross-field rules
      in packages/santa-core/src/route/parse.ts (legs exist, window ends inside the flight, time
      order, no overlap with refreshments, every kind present when non-empty) with tests in
      packages/santa-core/src/route/parse.test.ts
- [X] T005 Write failing tests then implement `encounterTimes`, `encounterPoint` in
      packages/santa-core/src/encounter/times.ts (+ times.test.ts): start = leg take-off + at ×
      flight; Ježíšek shift applies; point via `legPathFraction` on legs with a pit stop
- [X] T006 Write failing tests then implement `encounterState` in
      packages/santa-core/src/encounter/state.ts (+ state.test.ts): current with phase, next,
      `count` = started so far; before take-off / after return
- [X] T007 Add `encounter: EncounterState` to `JourneyState` in
      packages/santa-core/src/journey/state.ts and export the API from
      packages/santa-core/src/index.ts; fix test fixtures that build JourneyState
- [X] T008 Write failing planner tests in packages/route-data/scripts/encounterPlan.test.ts
      (each kind ≥ 1, 11 to 14 total on the shipped route, no gap between starts > 2 h 30 min, no two same kind in a row, ≥ 10 min from refreshments,
      inside one flight, stork/geese/jets over land, ufo over desert when available, deterministic)
- [X] T009 Implement the seeded planner packages/route-data/scripts/encounterPlan.ts and the CLI
      packages/route-data/scripts/encounters.ts (place via `flyoverText`, routeVersion 2026.4,
      `pnpm --filter @santa/route-data encounters` script in packages/route-data/package.json)
- [X] T010 Generate packages/route-data/data/route.json; add a data test in
      packages/route-data/src/route-data.test.ts (every kind present for the shipped route)

**Checkpoint**: core knows every encounter; nothing drawn yet.

## Phase 3: User Story 1 - Fighter jet escort (P1) MVP

**Goal**: the encounter machinery end to end with the jets.

**Independent Test**: clock inside a jets encounter: 3D jets, 2D icon, caption headline.

- [X] T011 [P] [US1] Write failing tests then implement captions and titles in
      apps/web/src/encounters/encounterText.ts (+ test): ≥ 3 variants per kind, ≤ 60 chars after
      filling the bringer's name, kind titles, `nextEncounterText`
- [X] T012 [P] [US1] Write failing tests then implement pure poses in
      apps/web/src/map/model/encounterPose.ts (+ test): per kind and phase, continuous across
      phase edges, `visible` false after leave, still = act pose
- [X] T013 [US1] Build procedural figures in apps/web/src/map/model/encounterModel.ts (jets with
      red/green trails, no markings; the other kinds follow in US3/US4) with a parts test
- [X] T014 [US1] Create apps/web/src/map/model/encounterScene.ts (lazy build, hide others) and wire
      it into apps/web/src/map/model/sleighLayer.ts; report `encounter: { kind, shown }` in the
      frame info and `window.__SANTA_ENCOUNTER__` in apps/web/src/map/MapView.tsx and
      apps/web/src/app/ticker.ts
- [X] T015 [P] [US1] 2D icons apps/web/src/map/encounterIcons.ts (SVG per kind) and overlay
      apps/web/src/map/encounterLayers.ts (+ tests), registered in apps/web/src/map/layers.ts and
      updated in apps/web/src/map/MapView.tsx (`data-encounter-overlay`); the layer is not
      interactive (FR-015: catches no clicks)
- [X] T016 [US1] Headline caption `info-encounter` in apps/web/src/panels/InfoPanel.tsx (+ test)

## Phase 4: User Story 2 - Every kind at least once (P1)

- [X] T017 [US2] e2e apps/web/e2e/encounters.spec.ts: schedule from `__SANTA_STATE__` / route has
      all kinds; two instants in different encounters show different kinds

## Phase 5: User Story 3 - Parallel-dimension visitor (P1)

- [X] T018 [US3] Portal and see-through other gift-bringer in
      apps/web/src/map/model/encounterModel.ts / encounterScene.ts (Ježíšek figure for Santa, a
      Santa team clone for Ježíšek); icon `encounter-parallel`

## Phase 6: User Story 4 - The other kinds (P2)

- [X] T019 [P] [US4] UFO (saucer, beam), stork (bundle), station (high above, blinking), geese
      (V of 7), balloons (one caught) in apps/web/src/map/model/encounterModel.ts with icons in
      apps/web/src/map/encounterIcons.ts

## Phase 7: User Story 5 - Countdown, counter, log (P2)

- [X] T020 [US5] "Encounters" fact button with count and mystery countdown in
      apps/web/src/panels/InfoPanel.tsx; four-column three-column-layout replacement in
      apps/web/src/styles/app.css (R7)
- [X] T021 [US5] Log dialog apps/web/src/encounters/EncountersDialog.tsx (+ test), store flag in
      apps/web/src/app/store.ts; total `summary-encounters` in apps/web/src/panels/Summary.tsx;
      text-only view shows the same panel

## Phase 8: User Story 6 - Camera and sound (P3)

- [X] T022 [P] [US6] Generalise apps/web/src/map/refreshmentZoom.ts to keyed close-ups (+ tests)
      and feed encounters from apps/web/src/map/follow.ts
- [X] T023 [P] [US6] apps/web/src/audio/encounterSounds.ts cues and synth (+ tests), wired in
      apps/web/src/audio/useSleighBells.ts; `__SANTA_AUDIO__.encounterSounds`

## Phase 9: Polish

- [X] T024 e2e checks in apps/web/e2e/encounters.spec.ts for 3D figure, 2D icon, caption,
      countdown hiding the kind, log, camera close-up (clicks: the encounter layer is never in the
      clicked-layer list of apps/web/src/map/layers.ts, so it cannot catch them); run the full suite and fix existing specs
      whose fixed instants now fall into an encounter
- [X] T025 Panel height measurement at desktop, short desktop, phone and landscape phone (SC-006)
- [X] T026 Perf side-by-side during an encounter (SC-005) with `pnpm --filter @santa/web perf`
- [X] T027 README feature bullet, guide text in apps/web/src/guide/guideContent.ts if it lists
      journey events
- [X] T028 lint, typecheck, unit tests, `pnpm audit --audit-level=critical`

## Dependencies

Phase 2 blocks all stories. US1 builds the shared scene/overlay/panel; US3 and US4 extend
encounterModel/icons; US5 and US6 depend only on Phase 2 and the panel/follow files.

## Implementation Strategy

MVP = Phase 2 + US1. Then US3/US4 (figures), US5 (panel), US6 (camera, sound), polish.

## Phase 10: Convergence

- [X] T029 Show a mystery teaser for the first encounter (its time, not its kind) in the
      pre-departure countdown in apps/web/src/panels/Countdown.tsx per Spec edge case "Before
      take-off" (partial)
- [X] T030 Hold the flat encounter visitor at its rest place (fading only) when reduced motion is
      preferred, in apps/web/src/map/encounterLayers.ts and apps/web/src/map/MapView.tsx per Spec
      edge case "Reduced motion" / FR-015 (partial)
