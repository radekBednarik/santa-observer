---
description: 'Task list for Believable Encounters and a Real Close-Up'
---

# Tasks: Believable Encounters and a Real Close-Up

**Input**: Design documents from `specs/025-encounter-realism/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/close-up.md

**Tests**: TDD on critical paths (Constitution III): close-up, framing, proportions, trails, wings.

## Phase 1: Setup

- [X] T001 Capture "before" screenshots of every encounter and refreshment, for both gift-bringers, at
      1440x900 and 390x844 with a scratch spec in apps/web/e2e/ (never committed)

## Phase 2: Foundational (blocking)

- [X] T002 Rename apps/web/src/map/refreshmentZoom.ts (+ test) to closeUp.ts (`createCloseUp`) and
      update the import in apps/web/src/map/follow.ts; behaviour unchanged

## Phase 3: User Story 1 - The camera really zooms to the gift-bringer (P1) MVP

**Goal**: size, framing and a one-level zoom from one controller.

**Independent Test**: follow into an air drop and an encounter; `sizePx` grows, then eases back.

- [X] T003 [US1] Failing tests, then `sceneOf(state, bringer)`, `framing(scene)` (share, focus),
      `closeUpSizePx(...)` (blend by amount; hand zoom factor `2^(0.6 dz)` clamped to 0.4..1.6; never
      below `sizePx`) and `closeUpCenter(...)` (focus offset, `tan(pitch)` capped at 60°, date line and
      poles) in apps/web/src/map/closeUpScene.ts (+ closeUpScene.test.ts)
- [X] T004 [US1] Failing tests, then in apps/web/src/map/closeUp.ts (+ test): `ZOOM_IN_LEVELS` 1 over
      two seconds; `view()` with `amount` eased over two seconds, held after `cancel()`, eased out when the
      event ends or following stops, the ended scene kept while easing out
- [X] T005 [US1] Failing tests, then in apps/web/src/map/follow.ts (+ test): aim at the scene during a
      close-up in the free and the chase view, `closeUp()` for the 3D layer
- [X] T006 [US1] Draw the team, its helper and the current stand at the close-up size in
      apps/web/src/map/model/sleighLayer.ts (`getCloseUp` option, other stands at the usual size,
      `placement.closeUp`), wired in apps/web/src/map/MapView.tsx
- [X] T007 [US1] Update apps/web/e2e/encounters.spec.ts and refreshments.spec.ts: one level of zoom and
      the enlarged `sizePx`; a wheel turn during a close-up keeps the team enlarged

## Phase 4: User Story 2 - Two gift-bringers of matching size (P1)

**Goal**: true scale both ways, full Santa team, fitting portal.

**Independent Test**: measured head sizes of the built figures.

- [X] T008 [US2] Failing tests, then `VISITOR_RATIO` 0.35, `FigurePose.scale`, places and portal size
      per watched gift-bringer in apps/web/src/map/model/encounterPose.ts (+ test): visitor grows out of
      the portal, never overlaps the watched gift-bringer in the act
- [X] T009 [US2] Failing tests, then in apps/web/src/map/model/encounterModel.ts (+ test): heads within
      10 % both ways, portal scaled to the visitor, optional herd of nine reindeer made see-through and
      galloping, everything freed on dispose
- [X] T010 [US2] Lend cloned reindeer and the gallop clip from sleighLayer.ts through
      apps/web/src/map/model/encounterScene.ts
- [X] T011 [US2] Test in apps/web/src/map/model/encounterModel.test.ts that every scene's act fits: all
      figures within `0.5 / share` of the focus, for both gift-bringers; adjust slots and framing

## Phase 5: User Story 3 - Smoke trails that follow the jets (P2)

**Goal**: bending, widening, fading, drifting trails and weaving jets.

**Independent Test**: trail rings lie on the wingtip's past path.

- [X] T012 [US3] Failing tests, then `encounterPoseAt(kind, elapsedS)` and the weave with banking in
      apps/web/src/map/model/encounterPose.ts (+ test): continuous at phase edges, clear of the team
- [X] T013 [P] [US3] Failing tests, then trail rings and the tube mesh in
      apps/web/src/map/model/smokeTrail.ts (+ smokeTrail.test.ts): starts at the wingtip, follows past
      poses, radius grows, alpha falls to 0, puffs drift back with elapsed time
- [X] T014 [US3] Replace the cones in apps/web/src/map/model/encounterModel.ts; pass the elapsed time
      from encounterScene.ts; still trails with reduced motion or low quality

## Phase 6: User Story 4 - Wings that beat like wings (P2)

**Goal**: one bending wing for stork, geese and angels.

**Independent Test**: wing curves sampled over one beat.

- [X] T015 [P] [US4] Failing tests, then `wingSlope`, stork and goose beats and the bending mesh in
      apps/web/src/map/model/bendyWing.ts (+ bendyWing.test.ts): tip lags, fold on the upstroke, both
      sides mirrored, span length kept, finite normals
- [X] T016 [US4] Tapered feathered wings for the stork (beats and glides) and the geese (steady, out of
      step) in apps/web/src/map/model/encounterModel.ts
- [X] T017 [US4] Angels' wings: layered feathers on the bending wing in
      apps/web/src/map/model/jezisekModel.ts and jezisekAnimation.ts, used by sleighLayer.ts (folded at
      rest), helperModel.ts and standModel.ts, beating also for the visiting Ježíšek (FR-012); tests updated

## Phase 7: Polish

- [X] T018 Compare "after" screenshots with T001 at both sizes and tune shares, slots and shapes; delete
      the scratch spec apps/web/e2e/zz-shots.spec.ts
- [X] T019 [P] Update README.md and the guide text in apps/web/src/guide/guideContent.ts where they
      describe the close-up or encounters, if they do
- [ ] T020 Measure drawing cost side by side with `main` outside events (SC-006) and record it in
      specs/025-encounter-realism/research.md
- [ ] T021 Run `pnpm verify`, `pnpm format:check` and the full e2e suite
- [X] T022 Independent reviewer sub-agent on the diff (Constitution, Development Workflow); fix findings
      and re-review, at most 3 rounds

## Dependencies & Execution Order

- T001, T002 first. US1 (T003 to T007) in order. US2 and US3 both edit encounterPose.ts and
  encounterModel.ts: one after the other; T011 needs T003 and T012.
- T013 and T015 are independent of the rest.
- Polish last.

## Parallel Example

T013 (smokeTrail.ts) and T015 (bendyWing.ts) touch only new files.

## Implementation Strategy

MVP is US1: it improves every event by itself. Then US2, US3 and US4, each visible in screenshots.
