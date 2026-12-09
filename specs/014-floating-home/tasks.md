# Tasks: Floating Home – Santa's Sky Island and Ježíšek's Bethlehem Stable

**Input**: Design documents from `/specs/014-floating-home/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/home-ui.md, quickstart.md

**Tests**: TDD on the critical paths (Constitution III): home phase, home frame, layout
invariants, choreography continuity, ambient stillness, 2D home feature. Part-name tests for the
three.js builders (as `sleighModel.test.ts`); one e2e spec on the compose stack.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Create the pure-logic folder `apps/web/src/map/home/` (three.js-free; no new dependencies; plan.md)

---

## Phase 2: Foundational (blocking)

- [X] T002 [P] Write failing tests in `apps/web/src/map/home/homePhase.test.ts` for `homePhase(nowUtc, departureUtc, returnUtc, reduced)` covering every row of data-model.md "HomePhase" (`ROLL_OUT_MS = 12_000`; boundaries `dep - 12 s` → leaving 0, `dep` → away, `ret` → landing 0, `ret + 12 s` → parked; progress at the midpoints = 0.5) and reduced motion ("leaving → parked, landing → parked")
- [X] T003 [P] Implement `homePhase` and `ROLL_OUT_MS` in `apps/web/src/map/home/homePhase.ts`
- [X] T004 [P] Write failing tests in `apps/web/src/map/home/homeFrame.test.ts`: for Santa's committed route (`packages/route-data/data/route.json`) and `bringerRoute(route, 'jezisek')`, `homeFrame(route, departureUtc)` returns the route home (North Pole / Bethlehem ≈ 31.705, 35.202) and the heading equal to `getJourneyState(route, year, departureUtc).headingDeg` (no jump at departure)
- [X] T005 [P] Implement `homeFrame(route, departureUtc)` in `apps/web/src/map/home/homeFrame.ts` (research R9)
- [X] T006 Write failing tests in `apps/web/src/map/home/homeLayout.test.ts` for `homeLayout('santa')` and `homeLayout('jezisek')` with the data-model.md invariants: "every building and parked pose lies on the island top (inside `radius`)"; "the garage interior holds the sleigh's length" (`teamLayout().sleigh.scale`); "no two stalls overlap" (9 stalls); "the yard pose keeps the whole team on the island"; "the home point (origin) is at the island's front edge"; island top `> 0` (above the flight pose); 3 elf loops; Ježíšek: `figureRest` inside the stable footprint, `star` above the stable roof
- [X] T007 Implement `HomeLayout` and `homeLayout(kind)` in `apps/web/src/map/home/homeLayout.ts` (research R2, R5; team units, +Z forward, +X left, +Y up)
- [X] T008 Write failing tests in `apps/web/src/map/home/choreography.test.ts`: `leaving(0)` equals parked; `leaving(0.9999)` carrier ≈ identity and santa part poses ≈ `teamLayout()` positions with yaw 0; `landing(p)` equals `leaving(1 - p)` except carrier yaw (`landing(0)` yaw = `returnYawRad`, yaw 0 from the end of the glide); doors closed at parked/away, open mid-walk; `away` → `teamAtHome = false`; glide distance to identity decreases monotonically with progress; Ježíšek: angels at `angelRest` when parked and at flight offsets (0,0,0 delta) at `leaving(→1)`, `wingsFolded` 1 → 0; `walking` true only while a deer moves
- [X] T009 Implement `choreography(layout, phase, returnYawRad)` and `HomePose` in `apps/web/src/map/home/choreography.ts` (research R4 timings: doors 0–0.12, reindeer 0.12–0.5 staggered, sleigh 0.3–0.55, wait, glide 0.62–1, doors close 0.8–1; Ježíšek angels 0.1–0.5, rise 0.5–0.65, glide 0.65–1); also export `headingToYawRad(deltaDeg)` = `-delta` in radians (research R4 convention)
- [X] T010 [P] Write failing tests in `apps/web/src/map/home/homeAnimation.test.ts`: `smokePuff`, `bulbGlow`, `elfPose`, `idleSway` bounded and periodic; constant over time when `still`; elves stay on the island (`homeLayout('santa')`); different indices have different phases
- [X] T011 [P] Implement `smokePuff`, `bulbGlow`, `elfPose`, `idleSway` in `apps/web/src/map/home/homeAnimation.ts` (research R7)

**Checkpoint**: all decisions are pure and tested.

---

## Phase 3: User Story 1 – Santa's home with the team parked (P1) 🎯 MVP

**Goal**: the floating island compound at the North Pole with the team parked, ambient life, and the 2D house picture.

**Independent Test**: preview 1 h before departure in 3D → home drawn, phase `parked`, parts present; 2D → home picture visible.

- [X] T012 [P] [US1] Write a part-name test in `apps/web/src/map/model/homeModel.test.ts`: `buildHome()` root children names equal the Santa list of contracts/home-ui.md "`window.__SANTA_HOME_PARTS__`"; exposes handles for garage door, stable doors, smoke puffs (6), bulb instances, elves (3), and `dispose()`
- [X] T013 [US1] Build Santa's compound in `apps/web/src/map/model/homeModel.ts` from primitives (rocky lathe underside, snowy top, house with lit windows and chimney, garage with a lifting door, 9-stall stables with doors, tree with `InstancedMesh` bulbs, 6 smoke puffs, 3 elves with green tunics and red hats); static parts merged per material; self-glow like the team (research R6)
- [X] T014 [US1] Extend `SleighLayerOptions` with `getHome(): HomeFrame | null` and `SleighFrameInfo` with `home` (contracts/home-ui.md) in `apps/web/src/map/model/sleighLayer.ts`; build the home scene lazily per bringer, own lights, dispose on remove/switch
- [X] T015 [US1] In `apps/web/src/map/model/sleighLayer.ts` draw the home: compute the home matrix from `getHome()` with the shared per-frame size (globe/mercator blend and horizon check as for the team), render the home scene, then when `teamAtHome` render the team with the home matrix and a carrier group posed by `choreography` (parts posed per deer/sleigh, gallop clip at 40 % while walking, frozen + `idleSway` and head nod when parked), else render the team as today after a depth clear; apply ambient animation (still under reduced motion or low quality); no per-frame allocation
- [X] T016 [US1] Wire `getHome` (memoised `homeFrame(bringerRoute(route, bringer), state.departureUtc)`), `window.__SANTA_HOME__`, `window.__SANTA_HOME_PARTS__`, `data-home` and `data-home-phase` (written only on change) in `apps/web/src/map/MapView.tsx`; declare the window globals where `__SANTA_MODEL__` is declared
- [X] T017 [P] [US1] Add the 2D pictures `apps/web/public/icons/home.svg` (snowy house) and `apps/web/public/icons/stable.svg` (stable with star) in the style of `icons/sleigh.svg`
- [X] T018 [US1] Write failing tests in `apps/web/src/map/layers.test.ts` for `homeFeature(route, bringer, projection)` (Santa → North Pole clamped as `santaFeature`; Ježíšek → Bethlehem) and for `applyBringerStyle` switching the `home` layer picture (`home` / `home-stable`)
- [X] T019 [US1] Implement the `home` source + symbol layer below `santa`, picture loading, `homeFeature` and the bringer switch in `apps/web/src/map/layers.ts`; set the source data and the layer visibility (same rule as the flat sleigh, `data-home-icon`) in `apps/web/src/map/MapView.tsx`
- [X] T020 [US1] Write `apps/web/e2e/home.spec.ts` scenarios 1 and 6 of quickstart.md (parked before departure; 2D picture)

**Checkpoint**: MVP – Santa is parked at home.

---

## Phase 4: User Story 2 – Roll-out and lift-off at departure (P1)

**Goal**: the 12 s roll-out ending exactly at the flight pose; empty home during the journey.

**Independent Test**: preview dep − 12 s, − 6 s, + 1 s → parked/leaving ≈ 0.5/away with the home still drawn.

- [X] T021 [US2] Verify in `apps/web/src/map/model/sleighLayer.ts` that door handles follow `pose.doors`, the reindeer/sleigh poses follow the leaving choreography and that `away` draws the empty home (doors closed) with the team as before
- [X] T022 [US2] Add quickstart scenarios 2, 3 and 7 (leaving midpoint, away with home drawn and `__SANTA_MODEL__` at the state position, reduced motion parked) to `apps/web/e2e/home.spec.ts`

---

## Phase 5: User Story 3 – Landing back home (P2)

**Goal**: the mirrored 12 s landing after the return.

**Independent Test**: return + 6 s → landing ≈ 0.5; return + 13 s → parked.

- [X] T023 [US3] Pass the return yaw (`headingToYawRad(state.headingDeg - home.headingDeg)` while `returned`) to `choreography` in `apps/web/src/map/model/sleighLayer.ts`
- [X] T024 [US3] Add quickstart scenario 4 (landing midpoint, parked after) to `apps/web/e2e/home.spec.ts`

---

## Phase 6: User Story 4 – Ježíšek's floating stable in Bethlehem (P2)

**Goal**: the cloud island stable with star and glow; Ježíšek and angels resting, rising and returning.

**Independent Test**: choose Ježíšek; before his departure → stable parts drawn at Bethlehem; switch back → Santa's home.

- [X] T025 [P] [US4] Write a part-name test in `apps/web/src/map/model/stableModel.test.ts`: `buildStable()` children equal the Ježíšek list of contracts/home-ui.md; `dispose()`
- [X] T026 [US4] Build the cloud island, open-fronted stable, Star of Bethlehem and lantern glow in `apps/web/src/map/model/stableModel.ts` (gentle, respectful, specs/012 palette)
- [X] T027 [US4] Expose the angel groups (`angel-left`, `angel-right`) and wing pivots in `apps/web/src/map/model/jezisekModel.ts` if not already reachable; pose them from the Ježíšek choreography (rest offsets, folded wings) in `apps/web/src/map/model/sleighLayer.ts`; switch homes on a bringer switch
- [X] T028 [US4] Add quickstart scenario 5 (Ježíšek parked at Bethlehem, stable parts) and a switch back to Santa to `apps/web/e2e/home.spec.ts`

---

## Phase 7: Polish & Cross-Cutting

- [X] T029 Run `pnpm lint`, `pnpm typecheck` (tsc after any eslint autofix), `pnpm test` and fix findings
- [X] T030 Rebuild the stack (`docker compose up -d --build`) and run the full `pnpm e2e` alone; check existing specs that assume a hovering team before departure or after return (e.g. `sleigh-model.spec.ts`, `jezisek.spec.ts`, `time-gating.spec.ts`) still pass
- [X] T031 Take screenshots of the parked home, mid-roll-out and the Ježíšek stable for a visual check of the look (scratchpad), and adjust proportions/colours
- [X] T032 Check performance: draw calls added by the home (< 40) and no per-frame allocation in the home draw path in `apps/web/src/map/model/sleighLayer.ts`
- [X] T033 Mark tasks complete and update the README feature list in `README.md` if it lists 3D features
- [X] T034 Keep the North Pole home on screen while following on the globe: `poleZoomCap` in `apps/web/src/map/follow.ts` with tests in `apps/web/src/map/follow.test.ts` (research R11, spec Edge Cases "Follow mode at home")
- [X] T035 Widen the clock pause margin in `apps/web/e2e/natural-turns.spec.ts` (a busy page could run past a 100 ms pause point; flaky during T030)

## Dependencies

- Phase 2 blocks all stories. US1 blocks US2–US4 (layer wiring). US2 and US3 depend on US1 only; US4 depends on US1.
- Within Phase 2: T002→T003, T004→T005, T006→T007→T008→T009, T010→T011 (T011 needs T007's layout).

## Parallel Examples

- Phase 2: T002/T003, T004/T005 and T010 in parallel with T006.
- US1: T012, T017 and T018 in parallel before T013/T019.
- US4: T025 in parallel with US2/US3 work.

## Implementation Strategy

MVP = Phases 1–3 (Santa parked at home, 2D picture). Then the departure roll-out (US2), the
landing (US3) and Ježíšek's stable (US4); polish last.

## Phase 8: Convergence

- [X] T036 Describe the landing as built in `specs/014-floating-home/data-model.md` "Choreography" and `research.md` R4 (team turns to face the buildings, reindeer walk in head first and turn round in their stalls; not a literal `leaving(1 - p)`) per data-model "Choreography" / T008 (contradicts)
- [X] T037 Record in `specs/014-floating-home/research.md` R6 that the idle nod is a small body pitch, not a `Head` bone rotation (the gallop clip owns the bone) per research R6 (partial)
- [X] T038 Correct the allocation claim in `specs/014-floating-home/plan.md` Performance Goals: small per-frame objects (pose, elf poses, clip matrices) as in the existing draw path; only the gift pool is allocation-free per plan Technical Context / T032 (contradicts)

## Phase 9: Zoom in to the home (user feedback)

- [X] T039 Let the globe camera centre on the pole and keep the visitor's zoom: `poleConstrain` in `apps/web/src/map/poleConstrain.ts` (+test), installed with `setTransformConstrain` in `apps/web/src/map/MapView.tsx`; remove `poleZoomCap` from `apps/web/src/map/follow.ts` (research R12)
- [X] T040 Add `homeSizePx` in `apps/web/src/map/model/size.ts` (+tests) and the choreography `flight` blend in `apps/web/src/map/home/choreography.ts` (+tests); draw the home at its own size and scale the team through the glide in `apps/web/src/map/model/sleighLayer.ts` (FR-010)
- [X] T041 Follow the home at home on the globe and frame it from the front once per home: `homeTarget` / `HomeView` in `apps/web/src/map/follow.ts` (+tests), `view` in the frame info and `__SANTA_MAP_ZOOM__` (spec Edge Cases "Follow mode at home")
- [X] T042 Show Ježíšek under the eave: rest just inside the open front (`apps/web/src/map/home/homeLayout.ts`), higher stable walls and a lantern haze clear of the floor (`apps/web/src/map/model/stableModel.ts`)
- [X] T043 E2E: zooming in at the home is kept while following (`apps/web/e2e/home.spec.ts`)

## Phase 10: Map-sized home (user feedback)

- [X] T044 Give the home a real-world size with a small minimum and a screen cap: `homeSizePx(zoom, viewport, centerLat)`, `HOME_UNIT_KM`, `HOME_MIN_UNIT_PX` in `apps/web/src/map/model/size.ts` (+tests) (FR-010, research R13)
- [X] T045 Fade the follow aim offset out as the home gets small on screen in `apps/web/src/map/model/sleighLayer.ts` (research R13)
