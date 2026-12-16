---
description: 'Task list for Automatic Landmark Tiles'
---

# Tasks: Automatic Landmark Tiles

**Input**: Design documents from `/specs/022-auto-landmark-tiles/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, quickstart.md

**Tests**: TDD is mandatory for critical logic (constitution III): the preference, the store rules, the
tour, the view classification, the tile's two behaviours and the highlight get failing tests first. e2e
uses the injected clock; no real-time waits on animation.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [x] T001 Seed `autoLandmarks: false` in `SUITE_PREFERENCES` of apps/web/e2e/fixtures.ts (tiles must not open over the other specs; first-visit specs keep the real default)

---

## Phase 2: Foundational (blocks all stories)

- [x] T002 [P] Failing tests in packages/santa-core/src/prefs/prefs.test.ts, then `autoLandmarks: boolean` in packages/santa-core/src/prefs/prefs.ts: default `true`, missing or invalid gives `true`, serialized (FR-008)
- [x] T003 Failing tests in apps/web/src/app/store.test.ts, then in apps/web/src/app/store.ts: `autoLandmarks`, `landmarkOrigin: 'visitor' | 'auto' | 'kept'`, `setAutoLandmarks`, `showAutoLandmark`, and the transitions of data-model.md "App state" (FR-009, FR-010, FR-012); update saved-preference expectations in apps/web/src/services/preferences.test.ts
- [x] T004 [P] apps/web/src/landmarks/phoneLayout.ts: the phone query `(max-width: 600px), (max-height: 500px)`, `isPhoneLayout()` and `usePhoneLayout()` (research R6)

**Checkpoint**: state and preference ready.

---

## Phase 3: User Story 1 - Learn about landmarks while watching the flight (P1) MVP

**Goal**: tiles of landmarks in view open by themselves, 10 seconds each.

**Independent test**: quickstart A and B.

- [x] T005 [P] [US1] Failing tests, then apps/web/src/landmarks/landmarkTour.ts: every rule of data-model.md "Tour state" (order, 10 s, single landmark stays, leaving the view, 3 s pause, closed landmarks, holds, not active) (FR-001, FR-003 to FR-005, FR-010, FR-011, FR-014)
- [x] T006 [P] [US1] Failing tests, then apps/web/src/landmarks/landmarkView.ts: `good` / `edge` / `covered` / not in view from projected points, horizon round trip over 50 km, zoom below 3.5, obstacles (FR-002, research R2)
- [x] T007 [US1] apps/web/src/landmarks/useLandmarkTour.ts: every 500 ms build the step input from the map, the store (view 3D, follow, phase `in-flight` or `at-stop`, preview speed at most 60, phone layout) and the DOM (obstacles, the tile's reserved place, hover and focus, open dialog, hidden page) and apply the result through `showAutoLandmark`; use it in apps/web/src/map/MapView.tsx; expose `landmarksInView()` on `__SANTA_GEO__` (apps/web/src/app/ticker.ts) (FR-001, FR-009, FR-015, FR-016)
- [x] T008 [US1] Failing tests in apps/web/src/panels/LandmarkCard.test.tsx, then apps/web/src/panels/LandmarkCard.tsx: an `auto` tile is a `region`, does not take focus, closes with × and Esc, carries `data-origin` and the class `auto` (also `kept`); a `kept` tile is a dialog (FR-013)
- [x] T009 [US1] Tile place in apps/web/src/styles/app.css for `.landmark-card.auto` outside the phone layout: below the compass, clear of the info panel, preview banner and all buttons, lower photo and then no photo in short windows (FR-017, research R5)
- [x] T010 [US1] apps/web/e2e/auto-landmarks.spec.ts: quickstart A, B and F (overlap check at 601x720, 768x1024, 1024x501, 1280x720, live and in a preview)

**Checkpoint**: MVP.

---

## Phase 4: User Story 2 - See which landmark the tile is about (P1)

**Goal**: the open tile's landmark stands out on the map.

**Independent test**: quickstart C.

- [x] T011 [US2] Failing tests, then apps/web/src/landmarks/landmarkHighlight.ts: layer `geo-landmark-highlight` (same picture 1.6 times larger, name, overlap allowed, above the other `geo-*` layers), the filter that takes the landmark out of the normal layer, the ring layers, `set(landmark | null)`, basemap colours, `remove()` (FR-006, research R3)
- [x] T012 [US2] Connect it in apps/web/src/map/MapView.tsx (every landmark tile, both views, again after a style rebuild and a basemap change; `data-highlight` on the container) and let the click lookup in apps/web/src/map/layers.ts find the highlighted landmark, test in apps/web/src/map/layers.test.ts (FR-012)
- [x] T013 [P] [US2] The pulse in apps/web/src/landmarks/landmarkHighlight.ts: at rest in low quality, which reduced motion implies (FR-006)
- [x] T014 [US2] Extend apps/web/e2e/auto-landmarks.spec.ts: quickstart C in 3D (automatic) and 2D (tapped), ring drawn for the tile's landmark and pulsing, gone after closing; still ring with reduced motion

- [x] T014a Independent review of the Phase 2, US1 and US2 diff (constitution per-task loop, max 3 rounds)

---

## Phase 5: User Story 3 - Stay in control (P2)

**Goal**: one button turns it off; the visitor's own tiles win.

**Independent test**: quickstart D.

- [x] T015 [US3] Failing tests, then apps/web/src/landmarks/AutoLandmarksButton.tsx per contracts/ui.md, added to apps/web/src/app/Main.tsx after the snowfall button, styled in apps/web/src/styles/app.css (FR-007)
- [x] T016 [US3] Failing tests in apps/web/src/guide/guideContent.test.ts, then the guide line in apps/web/src/guide/guideContent.ts with a `phone` flag from apps/web/src/guide/useGuideSituation.ts (FR-018)
- [x] T017 [US3] Extend apps/web/e2e/auto-landmarks.spec.ts: quickstart D (off closes and survives a reload; × skips the landmark; a hand-opened tile stays past 10 s; tapping the automatic tile's landmark keeps it)

---

## Phase 6: User Story 4 - Phones stay uncluttered (P2)

**Goal**: nothing opens by itself on a phone, and there is no button.

**Independent test**: quickstart E.

- [x] T018 [US4] Extend apps/web/e2e/auto-landmarks.spec.ts: at 390x844 no tile and no button; shrinking a desktop window closes the automatic tile and keeps the saved choice (FR-015)
- [X] T018a Independent review of the US3 and US4 diff and of the fixes since T014a (max 3 rounds)

---

## Phase 7: Polish & Cross-Cutting

- [x] T019 [P] README.md: the feature in the feature list
- [x] T020 Look at it: screenshots of an automatic tile with its highlight on night and satellite basemaps, small windows and a phone; fix what looks wrong
- [X] T021 Processor time on and off with `pnpm --filter @santa/web perf`; record in specs/022-auto-landmark-tiles/results.md (SC-006)
- [X] T022 Full gates: lint, typecheck, unit tests, `pnpm audit --audit-level=critical`, full e2e suite
- [X] T023 `/speckit-converge` and whatever it appends

---

## Dependencies & Execution Order

- T001 to T004 first. US1 (T005 to T010) needs them.
- US2 needs T003 only; its 3D e2e part needs US1. US3 needs US1. US4 needs T004 and T007.
- Parallel: T002 with T004; T005 with T006; T013 with T011.

## Implementation Strategy

MVP is US1 plus US2 (both P1: a tile that opens by itself needs the highlight). US3 and US4 ship in the
same pull request.
