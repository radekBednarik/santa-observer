---
description: "Tasks: Animations Keep Running After Returning to the Tab"
---

# Tasks: Animations Keep Running After Returning to the Tab

**Input**: Design documents from `/specs/009-fix-tab-return-freeze/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/quality-monitor.md

**Tests**: Required. The quality decision is critical-path logic (constitution Principle III):
unit tests are written first and must fail before the implementation. E2E tests use Playwright's
fake clock (research R3), never real animation timing.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new dependency, package or configuration.

## Phase 2: Foundational

- [X] T001 Add `resume(): void` to the `QualityMonitor` interface with a doc comment ("The page is visible again: withdraw a slow-frame verdict and judge afresh after a warm-up") and an empty-bodied placeholder implementation, so tests compile, in apps/web/src/map/quality.ts

**Checkpoint**: The monitor exposes `resume()`; behaviour unchanged.

---

## Phase 3: User Story 1 - Animations resume after a tab switch (Priority: P1) MVP

**Goal**: The busy seconds after a return are an unjudged warm-up, like after page load.

**Independent Test**: 2D map, 6 s healthy frames, hide, show, 6 s slow frames: `data-quality` stays `high`.

### Tests for User Story 1 (write first, must fail)

- [X] T002 [US1] Unit tests in apps/web/src/map/quality.test.ts: (a) after a judged-ready monitor (12 s at 60 fps), `pause()`, `resume()` and then 6 s at 10 fps keeps quality `high`; (b) after `resume()`, slow frames for warm-up plus one full window (11 s at 10 fps) drop quality to `low` (FR-003); (c) `resume()` before the load-time warm-up finished still leaves the next window unjudged
- [X] T003 [P] [US1] E2E test "a busy return to the tab keeps full quality" in apps/web/e2e/tab-return.spec.ts: `setJourneyTime('2026-12-24T22:27:30.000Z')`, open `./` (2D, suite preferences), wait for `data-journey-ready="true"`, `page.clock.pauseAt(now + 100)`, step 6 s of 33 ms frames with `page.clock.fastForward(33)`, hide the page (override `document.visibilityState`/`document.hidden` to hidden and dispatch `visibilitychange`), show it again the same way, step 6 s of 100 ms frames, expect `data-quality="high"`

### Implementation for User Story 1

- [X] T004 [US1] Implement the warm-up part of `resume()`: `warmedUp = false` and `restart(undefined)` in apps/web/src/map/quality.ts
- [X] T005 [US1] In apps/web/src/map/MapView.tsx, the existing `visibilitychange` listener calls `monitor.pause()` when `document.visibilityState === 'hidden'` and `monitor.resume()` otherwise; update the comment

**Checkpoint**: T002 and T003 pass.

---

## Phase 4: User Story 2 - A return gives the device a fresh chance (Priority: P2)

**Goal**: An earlier slow-frame verdict is withdrawn on return; reduced motion still wins.

**Independent Test**: 3D globe, 11 s of slow frames gives `low` and a still team; hide, show: `high` at once and the team animates.

### Tests for User Story 2 (write first, must fail)

- [X] T006 [US2] Unit tests in apps/web/src/map/quality.test.ts: (a) a monitor that dropped to `low` from slow frames is `high` right after `resume()` and its subscriber is called once with `'high'`; (b) with reduced motion preferred, `resume()` keeps `low` and calls no subscriber (FR-004); (c) `pause()` alone does not withdraw the verdict (no change while hidden, FR-005); (d) `resume()` on a `high` monitor calls no subscriber
- [X] T007 [P] [US2] E2E test "returning to the tab brings the frozen 3D team back to life" in apps/web/e2e/tab-return.spec.ts: viewport 960x600, `test.slow()`, open, switch to 3D (`view-3d`), wait for `data-santa-model="ready"`, pause the clock, step 11 s of 100 ms frames, expect `data-quality="low"` and `data-model-animated="false"`; hide and show; expect `data-quality="high"`, step a few 33 ms frames, expect `data-model-animated="true"`

### Implementation for User Story 2

- [X] T008 [US2] Complete `resume()` in apps/web/src/map/quality.ts: wrap in `update(() => { slow = false; ... })` so listeners hear a quality change; update the file header comment ("one-way while the page stays visible; a return judges afresh")

**Checkpoint**: All unit and e2e tests pass.

---

## Phase 5: Polish & Cross-Cutting

- [X] T009 Run `pnpm verify` (lint, typecheck, unit tests, audit) and `pnpm format:check` from the repository root; fix findings
- [X] T010 Independent reviewer sub-agent on the full diff (constitution workflow, at most 3 rounds); fix findings
- [X] T011 Run quickstart validation (unit tests; e2e `tab-return` via CI against the composed stack; CI also builds the arm64 image, a merge gate) per specs/009-fix-tab-return-freeze/quickstart.md

## Dependencies & Execution Order

- T001 before all tests (compilation).
- US1: T002, T003 (parallel, different files) before T004, T005.
- US2 depends on T004 (same method): T006, T007 before T008.
- Polish after both stories.

## Parallel Example

```text
T002 (quality.test.ts) || T003 (tab-return.spec.ts)
T006 (quality.test.ts) || T007 (tab-return.spec.ts)
```

## Implementation Strategy

MVP is US1 (the reported freeze on a busy return). US2 removes the remaining reload cases. Both
are small; ship together in one PR.
