---
description: "Task list for Render CPU Budget"
---

# Tasks: Render CPU Budget

**Input**: Design documents from `/specs/019-render-cpu-budget/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/perf-cli.md, quickstart.md

**Tests**: TDD is mandatory for critical logic (constitution III): the frame gate, ticker gating,
the core path parts, the updater's redraw rules and the marker helpers get failing tests first.
The measurement command is a tool, not a test (timing-based).

**Organization**: by user story. US4 (the measurement command) is a prerequisite of the keep rule
for every other story, so it is built in the Foundational phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- **[Story]**: the user story (US1 to US4)

---

## Phase 1: Setup

- [X] T001 Record the baseline: build `main` at the root (`BASE_PATH=/ pnpm --filter @santa/web build`), serve it with `vite preview` on port 4173 and keep the numbers of the prototype runs (research R1) as the "baseline" column in specs/019-render-cpu-budget/results.md

---

## Phase 2: Foundational (US4 - measurement command, blocks the keep rule)

- [X] T002 [P] Write failing tests for the trace summary (`summariseTrace` sums `tdur`, falling back to `dur`, of `RunTask` events on `CrRendererMain` and `DedicatedWorker` threads only, ignores other threads and phases; `median` of odd/even lists and the empty-list error) in apps/web/perf/trace.test.ts, and add `perf/**/*.test.ts` to the `include` list in apps/web/vitest.config.ts
- [X] T003 Make the tests pass in apps/web/perf/trace.mjs
- [X] T004 Finish the measurement command per contracts/perf-cli.md in apps/web/perf/measure.mjs: options `--url --runs --seconds --warmup --scenario --hz --width --height --json`, the five scenarios, the output line format, a failing exit with the scenario's name when the journey or the 3D figure never becomes ready; remove the prototype's `perfskip` query hook
- [X] T005 Add the `"perf": "node perf/measure.mjs"` script to apps/web/package.json and make sure `pnpm lint` and `pnpm typecheck` cover or ignore apps/web/perf consistently (eslint config in eslint.config.js)
- [X] T006 Check SC-005: run `pnpm perf --scenario 2d-late --runs 5` twice on the baseline build and record both medians and spreads in specs/019-render-cpu-budget/results.md

- [X] T006a Independent review of the US4 diff (constitution per-task loop, max 3 rounds)

**Checkpoint**: the measurement is repeatable; US4 is delivered.

---

## Phase 3: User Story 1 - Frame cap (Priority: P1) MVP

**Goal**: journey updates at most 60/s (30/s in low quality), snowfall at most 60/s, gestures uncapped.

**Independent Test**: `pnpm perf --hz 144 --scenario 2d-late,2d-late-snow` against baseline and capped builds; unit tests of the gate and the ticker.

- [X] T007 [P] [US1] Write failing tests for the frame gate in apps/web/src/app/frameGate.test.ts: first frame runs; "a frame runs when `now - cadence >= interval - tolerance`" with tolerance 2 ms; the cadence advances by one interval, or becomes `now` when more than one interval behind; `reset()` makes the next frame run; changing the interval keeps the cadence; simulated 60/75/90/120/144/165/240 Hz displays with ±1 ms jitter give 60 updates/s at a 60 cap (and every frame at 60 Hz), 30 at a 30 cap (research R4 table)
- [X] T008 [US1] Implement `createFrameGate({ intervalMs, toleranceMs? })` with `shouldRun(now)`, `reset()`, `setInterval(ms)` in apps/web/src/app/frameGate.ts
- [X] T009 [US1] Write failing tests in apps/web/src/app/ticker.test.ts: with injected `requestFrame`/`monotonicNow`, frames closer than the cap do not compute (listeners not called, `__SANTA_STATE__` not reassigned) but the loop keeps scheduling; `setMaxFps(30)` halves updates; `start()`, `refresh()`, `setClock()`, `setRoute()` and the visibility return compute at once regardless of the gate and the visibility return resets the gate (FR-006); default cap is 60; and in apps/web/src/map/quality.test.ts: frame intervals alternating 13.9/20.8 ms (60 fps cap on a 144 Hz display) and steady 33.3 ms (30 fps cap) keep the quality high
- [X] T010 [US1] Gate the loop in apps/web/src/app/ticker.ts with the frame gate (time from the rAF callback's timestamp, else `monotonicNow`), add `setMaxFps(fps)` to the `Ticker` interface, reset the gate on visibility return
- [X] T011 [US1] In apps/web/src/map/MapView.tsx set the ticker's cap from the quality monitor (60 high, 30 low) on attach and on every quality change, and back to 60 on cleanup
- [X] T012 [P] [US1] Gate the snowfall loop at 60 fps with the frame gate in apps/web/src/festive/Snowfall.tsx (the step uses the time since the last drawn frame)
- [X] T013 [US1] Measure per research R7 (`--hz 144`, `2d-late` and `2d-late-snow`, 5 runs; plus `2d-late` at the browser's 60 Hz for FR-003) and record the numbers and the keep decision in specs/019-render-cpu-budget/results.md; if below 10 %, revert T010 to T012

- [X] T013a [US1] Independent review of the US1 diff (constitution per-task loop, max 3 rounds), before its measurement is final

**Checkpoint**: US1 measured and kept or reverted.

---

## Phase 4: User Story 2 - Path updates (Priority: P2)

**Goal**: the flown legs are re-sent only when they change; the current leg 4x/s; the glow only while visible.

**Independent Test**: `pnpm perf --scenario 2d-late,3d-late` with and without the change on top of the kept US1; e2e `daynight`, `jezisek`, `context-restore`, `view-switch`.

- [X] T014 [P] [US2] Write failing tests for `travelledPathParts(route, year, nowUtc, { stepKm })` in packages/santa-core/src/journey/path.test.ts: "`flown` followed by `head` without its first point equals `travelledPath(...)`" before departure, in flight, at a stop, after return, across the antimeridian and with a polar home; "`head[0]` equals `flown.at(-1)`"; `completedLegs` equals the visited count (all legs once returned)
- [X] T015 [US2] Implement and export `travelledPathParts` in packages/santa-core/src/journey/path.ts (and packages/santa-core/src/index.ts), sharing one computation with `travelledPath`
- [X] T016 [US2] Write failing tests in apps/web/src/map/updateMap.test.ts: `setTravelled` (flown part) is called only on the first update, invalidate, a `completedLegs`/step/projection/year change; `setTravelledHead` keeps the old rate (leg change or 250 ms); time going backwards redraws the flown part
- [X] T017 [US2] Update apps/web/src/map/updateMap.ts: `MapSink` gets `setTravelled(flown)` and `setTravelledHead(head)`, use `travelledPathParts`, redraw rules per data-model.md "Journey map layers"
- [X] T018 [P] [US2] In apps/web/src/map/layers.ts add `TRAVELLED_HEAD_SOURCE`/`TRAVELLED_HEAD_LAYER` (same paint and layout as `travelled`) and `TRAVELLED_GLOW_HEAD_SOURCE`/`TRAVELLED_GLOW_HEAD_LAYER` (line metrics, gradient, same visibility rule as the glow) right after their counterparts; `applyBringerStyle` dresses both; extend apps/web/src/map/layers.test.ts
- [X] T019 [US2] Wire MapView (apps/web/src/map/MapView.tsx): flown and head sinks; glow sources and both gradients only while the glow is visible (Ježíšek); `setGlow` computes each layer's gradient from its own part on daylight ticks and part changes; the gift-bringer effect invalidates the updater so the glow is filled at once
- [X] T020 [US2] Update e2e expectations that list journey layers (apps/web/e2e/daynight.spec.ts layer order) to include the head layers above `daynight-top`
- [X] T021 [US2] Measure (5 runs, `2d-late,3d-late`, vsync) against the US1 build, compare screenshots of 2D and 3D late in the journey (Santa and Ježíšek), record in specs/019-render-cpu-budget/results.md; if below 10 % in both scenarios, revert T015 to T020

- [X] T021a [US2] Independent review of the US2 diff (constitution per-task loop, max 3 rounds), before its measurement is final

**Checkpoint**: US2 measured and kept or reverted.

---

## Phase 5: User Story 3 - Santa marker (Priority: P3)

**Goal**: the flat marker moves without per-frame map data.

**Independent Test**: `pnpm perf --scenario 2d-late,3d-late` with and without the change on top of the kept US1/US2; e2e `smoke`, `sleigh-model`, `context-restore`, `jezisek`, `home`, `free-camera`.

- [X] T022 [P] [US3] Write failing tests in apps/web/src/map/santaMarker.test.ts for the pure helpers: size "32 px times 0.8 (zoom 1) to 1.2 (zoom 6), linear, clamped outside"; opacity "0.75 + 0.25 x daylight at Santa's true position (1 without a sun)"; the shown position clamps latitude in 2D as `santaFeature`; picture URL per gift-bringer
- [X] T023 [US3] Implement apps/web/src/map/santaMarker.ts: the helpers and `createSantaMarker(maplibre, map)` wrapping a MapLibre `Marker` (`rotationAlignment: 'map'`, `pitchAlignment: 'map'`, `opacityWhenCovered: '0'`, `pointer-events: none`, an `<img>` of the bringer's SVG) with `update(state, projection, sun)`, `setBringer`, `setVisible`, `resize on zoom`, `remove`
- [X] T024 [US3] Remove the `santa` source and symbol layer from apps/web/src/map/layers.ts (and `SANTA_LAYER` users: `applyBringerStyle`, `setSantaIconVisible`), keeping `santaFeature` for the refreshment overlay; update apps/web/src/map/layers.test.ts
- [X] T025 [US3] Wire MapView (apps/web/src/map/MapView.tsx): `setSanta` moves the marker (and still sets `window.__SANTA_RENDERED__`); visibility from the presentation rule (`data-santa-icon` unchanged); picture on gift-bringer change; removed on cleanup and on context loss, re-created on attach
- [X] T026 [US3] Update e2e that reference the `santa` layer (apps/web/e2e/daynight.spec.ts layer order) and check `smoke`, `sleigh-model`, `home`, `free-camera`, `jezisek`, `context-restore` still pass
- [X] T027 [US3] Measure (5 runs, `2d-late,3d-late`, vsync) against the US1+US2 build, compare screenshots of the marker (2D and globe, day and night, both gift-bringers), record in specs/019-render-cpu-budget/results.md; if below 10 %, revert T023 to T026

- [X] T027a [US3] Independent review of the US3 diff (constitution per-task loop, max 3 rounds), before its measurement is final

**Checkpoint**: US3 measured and kept or reverted.

---

## Phase 6: Polish & Cross-Cutting

- [X] T028 Final measurement of the shipped build against the baseline for all scenarios (60 Hz and `--hz 144` 2D), recorded in specs/019-render-cpu-budget/results.md, and SC-002 frame rates
- [X] T029 [P] README: a short "Measuring processor load" note pointing at `pnpm --filter @santa/web perf` and contracts/perf-cli.md
- [X] T030 Run `pnpm verify`, `pnpm format:check`, the full e2e suite against `docker compose up -d --build` and the Workers check (`pnpm cf:check`, contract e2e on `pnpm cf:dev`); fix failures
- [X] T031 Independent review of the whole diff (constitution workflow), fix findings (max 3 rounds)

---

## Dependencies & Execution Order

- Setup (T001) -> Foundational (T002-T006) -> US1 (T007-T013) -> US2 (T014-T021) -> US3 (T022-T027) -> Polish.
- The stories are sequential only because of the keep rule's ordering (each is measured on top of
  the previously kept ones, spec Clarifications); their code is independent.
- Within a story: tests -> implementation -> wiring -> measurement.

## Parallel Opportunities

- T002 with T007 and T014 (different files, pure logic).
- T012 (snowfall) with T010/T011.
- T018 (layers) with T015/T017.
- T022 tests with US2 work (different files).

## Implementation Strategy

MVP is US1 (the frame cap): the largest saving on fast displays for the least code. US2 and US3
follow, each kept only on measured merit. Every story ends with a measurement and a keep or revert
decision recorded in results.md.

---

## Phase 7: Convergence

- [X] T032 Align the measurement command's documented paths with the code (`apps/web/scripts/perf/measure.ts`, `trace.ts`, `trace.test.ts`, run as `node scripts/perf/measure.ts`) in specs/019-render-cpu-budget/plan.md "Source Code" and research.md R1 per plan: Project Structure (contradicts)
