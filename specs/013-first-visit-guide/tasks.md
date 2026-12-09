# Tasks: First-Visit Guide

**Input**: Design documents from `/specs/013-first-visit-guide/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/guide-ui.md, quickstart.md

**Tests**: TDD on the critical paths (Constitution III): `buildGuide` completeness and the
remembered-version rules. Component tests for the dialog wiring, one e2e on the composed stack.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Create the feature folder `apps/web/src/guide/` (no new dependencies; plan.md)

---

## Phase 2: Foundational (blocking)

- [X] T002 Write failing tests for the remembered version in `apps/web/src/guide/guideStorage.test.ts`: key `santa-observer:guide:v`; `shouldAutoOpenGuide` is true for missing, non-integer, `"0"`, negative and older (`< GUIDE_VERSION`) values, false for equal and newer; a throwing `getItem` means true; `markGuideSeen` writes `String(GUIDE_VERSION)` and swallows a throwing `setItem` (research R4, FR-006)
- [X] T003 Implement `GUIDE_VERSION = 1`, `GUIDE_KEY`, `shouldAutoOpenGuide(storage?)` and `markGuideSeen(storage?)` in `apps/web/src/guide/guideStorage.ts` (safe storage access like `services/preferences.ts`)
- [X] T004 Add `guideOpen: boolean`, `guideTrigger: 'auto' | 'button' | null`, `openGuide(trigger)` and `closeGuide()` to `apps/web/src/app/store.ts` (not persisted; data-model.md "Store additions"), with a store test in `apps/web/src/app/store.test.ts`

**Checkpoint**: storage and store ready.

---

## Phase 3: User Story 4 – Complete, concise, fitted content (P1)

Content first: every other story displays it.

**Goal**: `buildGuide(situation)` returns the pages and items for any situation, omitting nothing usable (FR-009 to FR-014, research R1).

**Independent Test**: unit tests per situation pass.

- [X] T005 [US4] Write failing tests in `apps/web/src/guide/guideContent.test.ts` covering: page order `welcome, map, follow, location, settings, preview`; at most 6 pages and 7 items per page and no empty page (SC-003); Ježíšek situation never contains "Santa" and names "Ježíšek" (FR-013); touch wording (tap, pinch, two fingers, double-tap) vs mouse wording (click, wheel, right-drag, Ctrl-drag, Shift + arrow keys, double-click) (FR-012); phase before → countdown + Watch preview, live → live details and no "preview" anywhere, after → summary + Watch preview, unknown → neither; preview mode → Preview page with 1x, 60x, 600x, Pause, Restart, Exit preview and no Watch preview; text-only view → no `map` / `follow` pages, no view or map switches, no stop clicks; globe unavailable → no turn/tilt, compass, orbit or Behind; audio unsupported → no sound item; and an inventory test: in the richest situations (mouse and touch, map view, globe, audio, each phase) every R1 feature keyword appears (Follow, Behind, compass, 2D map, 3D globe, Night map, Satellite, Gift-bringer, sound, snowfall, notices ×, About, How to use, My location search, Use my location, Clear, stop details Esc, remembered)
- [X] T006 [US4] Implement `GuideSituation`, `GuidePage` and `buildGuide(situation)` in `apps/web/src/guide/guideContent.ts` (data-model.md: pages `id` in `'welcome' | 'map' | 'follow' | 'location' | 'settings' | 'preview'`, "1..7 entries; a page with 0 items is dropped"; titles per contracts/guide-ui.md)
- [X] T007 [P] [US4] Implement `usePointerKind()` in `apps/web/src/guide/usePointerKind.ts`: `matchMedia('(pointer: coarse)')` → `'touch'` else `'mouse'`, live `change` listener, `'mouse'` without `matchMedia` (research R5)
- [X] T008 [US4] Implement `useGuideSituation()` in `apps/web/src/guide/useGuideSituation.ts`: map store `bringer`, `snapshot.phase` (R6), `mode`, `webgl2Supported`, `globeSupported`, `isAudioSupported()` and `usePointerKind()` to a `GuideSituation`

**Checkpoint**: content complete and tested.

---

## Phase 4: User Story 1 – A first visit opens a short guide (P1) MVP

**Goal**: a step-by-step modal opens after loading on a first visit.

**Independent Test**: nothing saved → guide opens, Next/Back/Done work.

- [X] T009 [US1] Write failing component tests in `apps/web/src/guide/Guide.test.tsx` (stub `HTMLDialogElement.prototype.showModal`/`close` as `panels/About.test.tsx` does): opening calls `showModal`; first page shows "1 of M" and no Back; Next/Back move pages and focus the new heading; `aria-labelledby` matches the current heading id; last page shows Done, no Next; × is labelled "Close guide" on every page; a `close` event calls `markGuideSeen` and `closeGuide`; when the page list shrinks while open (e.g. preview ends on the Preview page) the guide stays open on the nearest page (FR-002, FR-003, FR-004, FR-007, FR-008, FR-015)
- [X] T010 [US1] Implement `GuideDialog` in `apps/web/src/guide/Guide.tsx` per contracts/guide-ui.md: native `<dialog>` opened with `showModal()` when `guideOpen`, starts at page 1 on every open, × and Done in `<form method="dialog">`, `close` handler remembers the version and closes; current page clamped if the page list changes while open (FR-015); `buildGuide` memoised on its situation (SC-005)
- [X] T011 [US1] Mount `<GuideDialog />` in `apps/web/src/app/Main.tsx` (for both map and text-only view) and add the auto-open effect: once `webgl2Supported !== null`, if `shouldAutoOpenGuide()` call `openGuide('auto')` once (FR-001, research R7)
- [X] T012 [P] [US1] Style `.guide-dialog` in `apps/web/src/styles/app.css` from the About dialog rules (theme variables, festive heading font, backdrop), a footer row for Back / progress / Next or Done, the × in the top corner; no transitions (FR-016)

**Checkpoint**: MVP: first visit sees the guide.

---

## Phase 5: User Story 2 – Closed once, never again (P1)

- [X] T013 [US2] Add a Main-level test in `apps/web/src/app/Main.test.tsx` (or Guide.test.tsx): with the version stored the guide does not auto-open; with an older value it does; closing it leaves `santa-observer:prefs:v1` unchanged (FR-017)
- [X] T014 [US2] Add the `guideSeen` fixture option (default `true`) to `apps/web/e2e/fixtures.ts`: an init script writes `"1"` to `santa-observer:guide:v` only when empty (research R10), so existing specs are unaffected

---

## Phase 6: User Story 3 – Reopen on demand (P1)

- [X] T015 [US3] Add `GuideButton` to `apps/web/src/guide/Guide.tsx` (`data-testid="guide-open"`, `aria-label="How to use"`, class `pill-button guide-button`, spans `.guide-label-full` "How to use" and `.guide-label-short` "?") calling `openGuide('button')`; on close with trigger `'button'` focus returns to it (FR-005); test in `apps/web/src/guide/Guide.test.tsx`
- [X] T016 [US3] Render `<GuideButton />` right after About in the pill row of `apps/web/src/panels/MyLocation.tsx`
- [X] T017 [P] [US3] CSS in `apps/web/src/styles/app.css`: hide `.guide-label-short` by default; under the phone query (`max-width: 600px`, `max-height: 500px`) show "?" as a round pill and hide the full label (research R8)

---

## Phase 7: Polish & Cross-Cutting

- [X] T018 Write `apps/web/e2e/guide.spec.ts` with `guideSeen: false`: first visit shows the guide after loading, step to the last page and Done; reload → not shown; Esc counts as seen; "How to use" reopens on page 1 and returns focus; Ježíšek wording; phone viewport (360 px) the "?" button is visible and the pill row fits
- [X] T019 [P] Add a README bullet about the guide and "How to use" in `README.md`
- [ ] T020 Run `pnpm verify`, `pnpm build`, `docker compose up -d --build --wait` and `pnpm e2e`; walk quickstart.md scenarios 1-6 with screenshots
- [ ] T021 Independent reviewer sub-agent per phase diff (Phases 2-7) and a final one over the whole feature diff (Constitution per-task loop, phases as task groups), fix findings (max 3 rounds each)

## Dependencies

- T002 → T003; T004 independent of T002/T003.
- US4 (T005-T008) has no dependency (pure content); US1 needs US4.
- US1 (T009-T012) needs T003, T004, T006, T008.
- US2 needs US1. US3 needs US1. Polish needs all.

## Parallel Opportunities

- T002 with T004; T007 with T005/T006; T012 and T017 (CSS) alongside component work; T019 anytime.

## Implementation Strategy

MVP = Phases 1-4 (guide opens on first visit). Then remembered state (US2), reopen (US3), e2e and
review. Commit per phase with Conventional Commit messages.
