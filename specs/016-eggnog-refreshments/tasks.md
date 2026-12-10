# Tasks: Eggnog Refreshments – Pit Stops and Air Drops

**Input**: Design documents from `/specs/016-eggnog-refreshments/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/refreshments.md, quickstart.md

**Tests**: Required on critical paths by Constitution III (TDD): write the listed test first, see it
fail, then implement.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Add the refreshment schema to packages/santa-core/src/route/schema.ts: `RefreshmentSchema` (strict object: `id` matching `^rf-[a-z0-9-]+$`; `kind` `'pit-stop' | 'air-drop'`; `leg` integer ≥ 1; `at` number with `0 < at < 1`; `durationSeconds` integer; optional `names` `{ santa, jezisek }` non-empty strings; optional `country` non-empty; optional `countryCode` `^[A-Z]{2}$`) and an optional `refreshments` array on `RouteSchema`; export `Refreshment` type. Test first in packages/santa-core/src/route/parse.test.ts (valid route with/without refreshments parses; bad id/kind/at rejected)

## Phase 2: Foundational (blocks all stories)

- [X] T002 [P] Write failing tests in packages/santa-core/src/refreshment/phases.test.ts for `PIT_STOP_PHASES` (landing 20, drinking 140, take-off 20), `AIR_DROP_PHASES` (fly-in 25, lower 15, drinking 40, raise 15, fly-away 25), `durationOf(kind)` and `phaseAt(kind, elapsedS)` → `{ phase, phaseProgress }` (boundaries, clamping)
- [X] T003 Implement packages/santa-core/src/refreshment/phases.ts to pass T002
- [X] T004 Write failing cross-field validation tests in packages/santa-core/src/route/parse.test.ts: "refreshments are in strictly increasing `leg` order"; `1 ≤ leg ≤ stops.length - 1`; `durationSeconds` = 180 for pit stops, 120 for air drops; pit stop: `F - 180 ≥ F / 2` and `at` inside a land span of the leg; air drop: `at·F + 120 ≤ F` and `[at, at + 120/F]` overlaps no land span; air drops carry no `names`/`country`; pit stops must carry `names`, `country`, `countryCode`; duplicate ids and duplicate stand names rejected
- [X] T005 Implement the rules of T004 in packages/santa-core/src/route/parse.ts (reuse the relative-arrival helper for `F`)
- [X] T006 [P] Write failing tests in packages/santa-core/src/refreshment/times.test.ts for `refreshmentTimes(route, year)` (pit stop `startUtc = S + at·(F - D)`, air drop `startUtc = S + at·F`, `drinkStartUtc`/`drinkEndUtc`, memoised per route/year, Ježíšek via `bringerRoute` 6 h earlier) and `standPoints(route)` (position and heading = `sampleLeg(legs[leg], at·totalKm)`)
- [X] T007 Implement packages/santa-core/src/refreshment/times.ts to pass T006
- [X] T008 Write failing tests in packages/santa-core/src/journey/state.test.ts for pit-stop timing: arrival at every stop unchanged with refreshments (SC-001); position continuous at stand arrival and departure; parked at the stand (same position, `bankDeg` 0, heading = path heading at `at`, `phase` 'in-flight', `overLand` false) through the pit stop; giftsDelivered not increasing while parked and equal to world population at return (SC-005); air drop leaves positions identical to a route without it
- [X] T009 Implement pit-stop timing in packages/santa-core/src/journey/state.ts (timeline: per-leg pit stop lookup; land-seconds prefix uses `F - D`; in-flight branch maps leg time to path fraction per research R3)
- [X] T010 Write failing tests in packages/santa-core/src/refreshment/state.test.ts for `refreshmentState(route, year, now)`: before departure (none current, mugs 0, next = first), inside each phase of both kinds, mugs increase exactly at `drinkEndUtc`, never decrease, next skips the current one, after return (next null, mugs = count), route without refreshments (all null/0)
- [X] T011 Implement packages/santa-core/src/refreshment/state.ts and add `refreshment: RefreshmentState` to `JourneyState` in packages/santa-core/src/journey/state.ts (every branch)
- [X] T012 Export the contract API (contracts/refreshments.md) from packages/santa-core/src/index.ts; update route fixtures in packages/santa-core/src/test-utils/route-fixture.ts with an optional refreshments helper; fix type errors across apps/web (debug state, tests building JourneyState objects)
- [X] T013 [P] Write failing tests in packages/route-data/scripts/refreshmentPlan.test.ts for the pure planner `planRefreshments(route, legs, options)`: targets every 2 h, closest candidate, legs `1..n-1` only, ≥ 1 h apart, pit stops only on legs with `F ≥ 360 s` and a land span ≥ 2 % (stand at its middle), air drops only in water windows with 10 % margin, both kinds present, deterministic
- [X] T014 Implement packages/route-data/scripts/refreshmentPlan.ts (pure, R5) and the CLI packages/route-data/scripts/refreshments.ts (nearest GeoNames `cities1000` place for country from `.cache/`, elf and angel name lists, writes route.json with `routeVersion` `2026.3`); add `"refreshments"` script to packages/route-data/package.json
- [X] T015 Run the generator, commit packages/route-data/data/route.json, and add data checks in packages/route-data/src/refreshments.test.ts: parses; 10–12 refreshments; both kinds; start gaps 1–3.5 h (SC-002); arrivals equal the route without refreshments for Santa and Ježíšek (SC-001)
- [X] T016 [P] Add drink and helper texts to apps/web/src/bringer/bringer.ts (`drink`: "eggnog" / "hot cocoa", `helper`: "an elf pilot" / "two angels", stand-name picker by bringer) with tests in apps/web/src/bringer/texts.test.tsx

**Checkpoint**: core state and data ready; both views can read `state.refreshment`.

## Phase 3: User Story 1 – Pit stops (P1) 🎯 MVP

**Goal**: the gift-bringer lands at a stand, drinks, takes off; stands visible in both views.
**Independent test**: clock inside a pit stop → parked at stand, info panel "Refreshing at …", next arrival unchanged.

- [X] T017 [P] [US1] Write failing tests in apps/web/src/map/model/refreshmentPose.test.ts for `pitStopLift(phase, progress)` (1 → 0 during landing, 0 while drinking, 0 → 1 during take-off, eased, 1 outside) and `isDrinking(state)`
- [X] T018 [P] [US1] Write failing tests in apps/web/src/map/refreshmentLayers.test.ts for `standsCollection(route, bringer, times, now)` (one feature per pit stop, name by bringer, `used` once `now ≥ endUtc`) and `drinkingBadgeVisible(state)`
- [X] T019 [US1] Implement `pitStopLift`/`isDrinking` in apps/web/src/map/model/refreshmentPose.ts
- [X] T020 [P] [US1] Build the stand model in apps/web/src/map/model/standModel.ts: wooden hut, striped awning, steaming mug sign (cocoa sign and angel for Ježíšek, elf for Santa), steam puffs animated in high quality only, `setUsed(used)` dims the sign and hides steam; part-name test in apps/web/src/map/model/standModel.test.ts
- [X] T021 [P] [US1] Build canvas icons in apps/web/src/map/refreshmentIcons.ts: mug (fresh, used), drinking badge, plane, angels; test sizes/pixel ratio in apps/web/src/map/refreshmentIcons.test.ts
- [X] T022 [US1] Implement 2D stands and badge in apps/web/src/map/refreshmentLayers.ts (sources, `refreshment-stands` symbol layer, `drinking-badge` symbol layer on the gift-bringer, `addRefreshmentLayers`, `updateRefreshmentLayers` rebuilding stands only when the used count or bringer changes) and wire into apps/web/src/map/updateMap.ts / apps/web/src/map/MapView.tsx
- [X] T023 [US1] Draw stands in 3D in apps/web/src/map/model/sleighLayer.ts: `standScene` with its own sunlight, one draw per visible stand via `clipAt(stand, team size, heading)` offset beside the path, used state, lower the carrier by `ALTITUDE·(1 - lift)` during pit stops; report `__SANTA_REFRESHMENT__` frame info (`stands`, `lift`, `mugShown`)
- [X] T024 [US1] Add a drink mug to the sleigh (Santa) and to Ježíšek's figure in apps/web/src/map/model/helperModel.ts, shown while `isDrinking`, wired in apps/web/src/map/model/sleighLayer.ts
- [X] T025 [US1] Stand details card apps/web/src/panels/StandDetails.tsx (name, country, kind, planned/visited time like StopDetails) opened by clicking a stand marker; `selectedStandIndex` in apps/web/src/app/store.ts (one card at a time with stop details and My location); tests in apps/web/src/panels/StandDetails.test.tsx
- [X] T026 [US1] Info panel headline "Refreshing at <stand>, <country>" during a pit stop in apps/web/src/panels/InfoPanel.tsx (`info-refreshment`), test in apps/web/src/panels/InfoPanel.test.tsx

## Phase 4: User Story 2 – Air drops (P1)

**Goal**: elf biplane (angels for Ježíšek) lowers a basket; flight unchanged.
**Independent test**: clock in each air-drop phase → helper position and basket drop match the phase.

- [X] T027 [P] [US2] Write failing tests in apps/web/src/map/model/refreshmentPose.test.ts for `helperPose(phase, progress)`: fly-in from behind/above to hover, basket drop 0 → 1 during lower, 1 while drinking, 1 → 0 during raise, climb-away and invisible after fly-away; continuous at phase boundaries
- [X] T028 [US2] Implement `helperPose` in apps/web/src/map/model/refreshmentPose.ts
- [X] T029 [P] [US2] Build helpers in apps/web/src/map/model/helperModel.ts: red-and-green vintage biplane with propeller (spins in high quality), elf pilot, rope (scaled by basket drop) and basket; two angels holding a basket (reuse the angel builder from apps/web/src/map/model/jezisekModel.ts); part-name tests in apps/web/src/map/model/helperModel.test.ts
- [X] T030 [US2] Add the helper to the team scene in apps/web/src/map/model/sleighLayer.ts, posed each frame from `state.refreshment`, hidden otherwise; frame info `helper`, `helperShown`
- [X] T031 [P] [US2] Write failing tests in apps/web/src/map/refreshmentLayers.test.ts for `helperFeatures(state, projection, bringer)` (point behind-left of the marker along the heading; rope line only in lower/drinking/raise; nothing outside an air drop)
- [X] T032 [US2] Implement the 2D helper and rope (`refreshment-helper` symbol whose `-rope` picture draws the dashed rope) in apps/web/src/map/refreshmentLayers.ts, updated each frame; publish 2D `__SANTA_REFRESHMENT__` (`helper`, `helperShown`, `stands`)
- [X] T033 [US2] Info panel headline "Eggnog air drop" / "Hot cocoa air drop" in apps/web/src/panels/InfoPanel.tsx with test

## Phase 5: User Story 3 – Next refreshment and mug counter (P2)

**Goal**: the panel shows what comes next and how many mugs.
**Independent test**: before, during, after refreshments and after return.

- [X] T034 [US3] Write failing tests then add rows to apps/web/src/panels/InfoPanel.tsx: `info-next-refreshment` ("Pit stop at <name>, <country>" / "Air drop", hidden when none left), `info-next-refreshment-countdown`, `info-mugs` labelled "Mugs of eggnog" / "Mugs of hot cocoa"
- [X] T035 [US3] Add the total mugs (`summary-mugs`) to apps/web/src/panels/Summary.tsx and, before departure, the first refreshment to the countdown view in apps/web/src/panels/Countdown.tsx (tests in the matching *.test.tsx)

## Phase 6: User Story 4 – Automatic zoom (P3)

**Goal**: globe follow eases in during a refreshment and back out.
**Independent test**: zoom target and cancellation in unit tests; e2e reads `__SANTA_MAP_ZOOM__`.

- [X] T036 [P] [US4] Write failing tests in apps/web/src/map/refreshmentZoom.test.ts for a pure controller: start only when following on the globe, not reduced motion, ≥ 15 s left; target `min(zoom + 2, maxZoom)`; steps 1 level/s; returns to the remembered zoom after the end; user input cancels and forgets; a jump into the last 15 s does nothing
- [X] T037 [US4] Implement apps/web/src/map/refreshmentZoom.ts and use it in apps/web/src/map/follow.ts (`onUserInput` cancels; zoom passed to the per-frame `jumpTo`); wire reduced-motion and the state in apps/web/src/map/MapView.tsx

## Phase 7: User Story 5 – Sounds (P3)

**Goal**: drone and sip, synthesised, with the sound setting.
**Independent test**: cue planner unit tests; `__SANTA_AUDIO__.drone` / `sips`.

- [X] T038 [P] [US5] Write failing tests in apps/web/src/audio/refreshmentSounds.test.ts for `refreshmentCues(prev, next, jumped, bringer)`: drone on through a Santa air drop only, sip once at a drinking start seen live, nothing after a jump or switch except a continuing drone
- [X] T039 [US5] Implement apps/web/src/audio/refreshmentSounds.ts (cue planner + Web Audio drone and sip synthesis), expose the AudioContext from apps/web/src/audio/bellPlayer.ts, drive it from apps/web/src/audio/useSleighBells.ts with `shouldPlay`, gain and visibility; publish `drone`, `sips` in `__SANTA_AUDIO__`

## Phase 8: Polish & Cross-Cutting

- [X] T040 [P] e2e apps/web/e2e/refreshments.spec.ts: fixed preview time inside a pit stop and inside an air drop, both views: `__SANTA_STATE__.refreshment`, info panel texts, `__SANTA_REFRESHMENT__` (stands drawn, helper shown), Ježíšek switch; mug counter after return; in follow view at the follow zoom the stand and the helper are at least 20 px tall (SC-007, from the frame info size)
- [X] T041 [P] Mention refreshments in the About/guide texts where journey features are listed (apps/web/src/panels/About.tsx, apps/web/src/guide/guideContent.ts) if those lists exist
- [X] T042 Run lint, typecheck, unit tests, `pnpm audit --audit-level=critical`, rebuild docker stack, run the full e2e suite alone; measure (log, do not assert) the frame rate during a refreshment in both views (SC-006); visual check screenshots of pit stop and air drop in both views; run quickstart.md. Measured 2026-12-10 (headless Chromium, software WebGL, 1280x800, 3D): air drop 24.4 fps vs 26.0 just before it; pit stop 25.4 vs 28.5; 2D about 48-50 fps. Full e2e suite: 131 passed, 1 failed (tab-return busy-return quality, load-sensitive: passes 6/6 alone).

## Dependencies

- Phase 1 → Phase 2 → stories. US1 and US2 are independent after Phase 2 (both touch sleighLayer.ts, refreshmentPose.ts and refreshmentLayers.ts, so run them in sequence). US3, US4, US5 depend only on Phase 2. Polish last.

## Parallel examples

- Phase 2: T002, T006, T013, T016 in parallel (different files).
- US1: T017, T018, T020, T021 in parallel; then T019, T022, T023.
- US2: T027, T029, T031 in parallel.

## Implementation Strategy

MVP = Phase 1, 2 and US1 (pit stops visible and timed). Then US2 (air drops), US3 (panel), US4, US5,
polish. Commit after each task group; keep `pnpm test` green.
