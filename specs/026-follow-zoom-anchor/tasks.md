---
description: 'Task list for Zoom Stays on the Followed Gift-Bringer'
---

# Tasks: Zoom Stays on the Followed Gift-Bringer

**Input**: Design documents from `specs/026-follow-zoom-anchor/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/camera-input.md

**Tests**: TDD on critical paths (Constitution III).

## Phase 1: Setup

- [X] T001 Write apps/web/e2e/follow-zoom.spec.ts reproducing the fault (off-centre wheel with Follow
      on, 2D and 3D, at most 2 px of drift per observed frame) and see it fail on the current build

## Phase 2: Foundational

None.

## Phase 3: User Story 1 - Zoom on the followed gift-bringer (P1) MVP

**Goal**: every zoom while following stays on the followed centre, in both views.

**Independent Test**: off-centre wheel with Follow on; the centre stays on the gift-bringer.

- [X] T002 [US1] Failing tests, then in apps/web/src/map/cameraControls.ts (+ test): turn the scroll
      and touch zoom handlers off before on, so the anchor really changes (research R1), with a fake
      that ignores `enable` while on, like MapLibre; `zoomAroundCenter` = following in both views
- [X] T003 [US1] Failing tests, then the centre lock in apps/web/src/map/follow.ts (+ test):
      `setTransformCameraUpdate` returns the followed centre while following and nothing otherwise,
      the flight goes on during a gesture, recentre after two follow frames without a movement frame,
      2D waits for running eases, removed on dispose (research R2);
      the existing close-up, orbit and chase tests stay green (FR-007, FR-008)
- [X] T004 [US1] Failing tests, then the 2D input rules in apps/web/src/map/follow.ts (+ test): wheel,
      `zoomstart` and multi-touch `dragstart` keep following (research R3, FR-005)

## Phase 4: User Story 2 - Zoom at the pointer when not following (P1)

**Goal**: pointer-anchored zoom with Follow off, also after toggling.

**Independent Test**: Follow off, off-centre wheel; the place under the pointer stays.

- [X] T005 [US2] Toggle test (on, off, on) in apps/web/src/map/cameraControls.test.ts, and the
      Follow-off case (at most 5 px over at least half a level) for both views in
      apps/web/e2e/follow-zoom.spec.ts

## Phase 5: User Story 3 - Panning the 2D map still lets go (P2)

**Goal**: drag and arrow keys still turn Follow off in 2D.

**Independent Test**: drag or press an arrow key in 2D; Follow turns off.

- [X] T006 [US3] Tests in apps/web/src/map/follow.test.ts (arrow `keydown`, one-touch and mouse
      `dragstart`), and update apps/web/e2e/follow.spec.ts: a wheel notch in 2D keeps following

## Phase 6: Polish

- [X] T007 [P] Say in apps/web/src/guide/guideContent.ts (+ test) that zooming keeps the gift-bringer
      in the centre (FR-009)
- [X] T008 [P] Note in specs/001-santa-observer-mvp/spec.md FR-012 and specs/005-free-camera/spec.md
      FR-014 that specs/026 replaces their 2D zoom part
- [X] T009 Run `pnpm verify`, `pnpm format:check` and the full e2e suite; one independent
      review over the diff of T002 to T007, which share two small files (at most 3 rounds)

## Phase 7: Found by CI

- [X] T010 Keep a pinch going when the drawing quality drops (research R6):
      apps/web/src/map/whenStill.ts (+ test), used in apps/web/src/map/MapView.tsx; the pinch case in
      apps/web/e2e/follow-zoom.spec.ts changes the quality half way
- [X] T011 Room for slow runners: `test.slow()` on the older e2e tests that need nearly 60 s, and a
      longer limit for the e2e job in .github/workflows/ci.yml

## Dependencies

T001 → T002 → T003 → T004 → T005, T006 → T009. T007 and T008 at any time.

**Parallel example**: T007 and T008 touch no shared files.

## Implementation Strategy

US1 is the MVP. US2 and US3 guard behaviour that the change could break; all ship in one PR.
