# Tasks: Natural Turns Between Stops

**Input**: Design documents from `specs/006-natural-turns/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/core-api.md,
quickstart.md

**Tests**: Required by the constitution (Principle III) for the simulation engine (leg geometry,
journey state, path) and the time-jump presenter. The 3D roll wiring is glue; its sign has one
unit test. One e2e spec covers the visible flow.

**Per-task loop (constitution)**: failing test first where listed, then lint/typecheck/tests,
then an independent reviewer sub-agent on the task diff (max 3 rounds).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new dependency or package (plan.md Technical Context).

## Phase 2: Foundational (blocking prerequisites)

- [x] T001 Write failing tests, then add departure-arc leg geometry in new
      `packages/santa-core/src/journey/leg.ts` (+ `leg.test.ts`) per data-model.md "LegGeometry":
      constants `ARC_FRACTION = 0.05`, `ARC_MAX_RADIUS_KM = 40`, `MAX_BANK_DEG = 15`,
      `BANK_RAMP_DEG = 15`, `MIN_TURN_DEG = 0.5`; `legGeometries(route)` built sequentially and
      cached in a `WeakMap<Route, readonly LegGeometry[]>` (first leg and legs < 1 m have no arc;
      a zero-length leg carries over the previous arrival heading); arc per research R2 (centre
      `destination(from, r, h_in ± 90°)`, point `destination(C, r, bearing(C, from) ± θ)`, tangent
      `bearing(X, C) ∓ 90°`, exit θ* by 5° scan for the first sign change then bisection, right
      turn for an exact U-turn); short-hop rule per research R2a (`MAX_TURN_DEG_PER_S = 30`: legs
      whose arc would turn faster get `pivot = { fromDeg, toDeg, seconds: 1.5 × |Δ| / 30 }`
      instead; this needs the leg's flight seconds, so `legGeometries(route, year)` caches per
      route and year, or the pivot/arc choice takes a `flightSeconds` per leg from the timeline);
      `sampleLeg(leg, km)` returning `{ position, headingDeg, bankDeg }`
      (bank per research R7: `sign × 15 × min(1, θ*/30°) × smoothstep(min(θ, θ*−θ)/15°)`), with
      longitudes normalised to [-180, 180) and a pole position taking the other end's longitude
      (R6). Tests: "`arc.radiusKm ≤ 0.05 × greatCircle(from, to)` and `≤ 40`", "`arcKm / totalKm
≤ 0.25`", tangent at the exit equals bearing to `to` within 1e-6°, `sampleLeg(totalKm)` is
      exactly `to`, `sampleLeg(0)` heading equals the previous arrival heading, 90° right and left
      turns curve to the correct side, U-turn, no-turn (collinear stops) has no arc, 5 km hop gets
      a 250 m radius, antimeridian-crossing turn, leg to and from the North Pole, bank 0 at arc
      ends and on the straight, |bank| ≤ 15, a 5 s flight with a 120° turn gets a pivot (no arc)
      and its pivot peak rate ≤ 30°/s
- [x] T002 Export `legGeometries`, `sampleLeg`, `LegGeometry`, `ARC_FRACTION`,
      `ARC_MAX_RADIUS_KM`, `MAX_BANK_DEG` from `packages/santa-core/src/index.ts` (contracts/core-api.md)

**Checkpoint**: leg geometry available; journey state unchanged so far.

## Phase 3: User Story 1 - Santa turns smoothly after a stop (Priority: P1) 🎯 MVP

**Goal**: No heading jump at arrival, stop or departure; departure arc visible in the path.

**Independent Test**: Sample the real route once per second across the whole night: heading
changes ≤ 30° between samples; travelled path ends at Santa and contains the arc.

- [x] T003 [US1] Write failing tests, then switch `getJourneyState` in
      `packages/santa-core/src/journey/state.ts` (+ `state.test.ts`) to the leg geometry: in flight
      sample `legs[k]` at `fraction × totalKm` (research R4); heading at a stop = incoming leg's
      `arrivalHeadingDeg` (FR-002), except during the next leg's `pivot` window (last
      `pivot.seconds` before take-off) where it eases with smoothstep to `pivot.toDeg` (FR-015); add `bankDeg` to `JourneyState` (0 outside arcs). Keep phases,
      indices, `nextArrivalUtc`, gifts identical. Update existing tests that assert the old
      at-stop heading. New tests: no jump across arrival (1 ms before vs at), at-stop heading
      equals the final approach heading, first instant of flight heading equals the at-stop heading
- [x] T004 [US1] Add a full-route continuity test in new
      `packages/route-data/src/turns.test.ts` (route-data depends on core, not the reverse; load the
      route the way `packages/route-data/src/route-data.test.ts` does): sample once per second from departure to
      return and assert SC-001 (|Δheading| ≤ 30°), SC-003 (for every leg the arc ends within the
      first 25% of the flight), SC-004 (heading within 2° of the bearing from the sample to the
      position 50 ms later while in flight, skipping samples within 1 km of a pole), SC-005
      (|bankDeg| ≤ 15, 0 at stops), and SC-002 (arrival instants of every stop unchanged:
      `phase` becomes `at-stop` at `arrivalUtc(route, year, i)`)
- [x] T005 [US1] Write failing tests, then make `travelledPath` in
      `packages/santa-core/src/journey/path.ts` (+ `path.test.ts`) densify legs from the leg
      geometry: arc points every `7.5° × stepKm / 100` of turn (≥ 2 segments, ≤ `stepKm` apart), then the great-circle
      part; the current partial leg up to the sampled distance (FR-008). Tests: last point equals
      state position (unwrapped), path passes through every visited stop, a leg with a 90° turn
      contains points off the straight line from stop to stop within the arc radius
- [x] T006 [P] [US1] Check web consumers of `headingDeg` (`apps/web/src/map/layers.ts`,
      `apps/web/src/map/follow.ts`, `apps/web/src/map/model/sleighLayer.ts`) and web unit tests
      that build `JourneyState` literals (add `bankDeg: 0` where TypeScript requires it); run
      `pnpm --filter @santa/web test` and typecheck

**Checkpoint**: MVP: smooth turns in 2D and 3D, chase camera follows the smooth heading (FR-014).

## Phase 4: User Story 2 - The 3D sleigh leans into turns (Priority: P2)

**Goal**: 3D model rolls by `bankDeg`.

**Independent Test**: At a fixed instant mid-arc, `__SANTA_MODEL__.bankDeg` is non-zero with the
turn's sign and ≤ 15; while parked it is 0.

- [x] T007 [US2] In `apps/web/src/map/model/sleighLayer.ts` set the team root's roll from the
      drawn state's `bankDeg` (`rotation.z = bankDeg × π/180`, research R10: model axes X = left,
      Y = up, Z = forward, so positive = right-turn lean), reset to 0 when hidden; add `bankDeg` to
      the `placement` passed to `onFrame` and to `window.__SANTA_MODEL__` type in
      `apps/web/src/app/ticker.ts` and where `MapView.tsx` writes it. Extract the angle→roll
      conversion as a tiny pure helper in `apps/web/src/map/model/placement.ts` with a unit test
      for the sign (right turn → positive roll about forward axis tilts up towards −X)

## Phase 5: User Story 3 - No snaps at the end of the night or on time jumps (Priority: P3)

**Goal**: No snap on landing at the Pole; display heading eases after time jumps.

**Independent Test**: Heading unchanged across the return instant; after a preview jump the
displayed heading reaches the computed one within 0.5 s.

- [x] T008 [US3] Write failing tests, then in `packages/santa-core/src/journey/state.ts`
      (+ `state.test.ts`): `returned` heading = flight home's `arrivalHeadingDeg` (FR-009); a
      position exactly at a pole takes the adjacent leg's longitude in `pre-departure` (first
      stop's longitude), at the departure instant, and in `returned` (the flight home's
      `straightFrom` longitude) (research R6). Update tests asserting `position == route.home` to
      latitude 90 with the expected longitude; `travelledPath` first point stays home as today
- [x] T009 [P] [US3] Write failing tests, then add `createTurnPresenter()` in new
      `apps/web/src/map/turnPresenter.ts` (+ `turnPresenter.test.ts`): `present(state, frameMs)`
      returns the state with `headingDeg` stepped the short way towards the computed value at up
      to `HEADING_EASE_DEG_PER_S = 720` and `bankDeg` at up to `BANK_EASE_DEG_PER_S = 60`, first
      call and `reset()` return the computed values, dt ≤ 0 holds. Tests: a 180° jump settles
      within 0.5 s of 60 fps frames (SC-006), wraps across 0/360, normal playback (change of
      ≤ 5°/s) is passed through with no lag, other fields untouched
- [x] T010 [US3] Route ticker frames through the presenter in `apps/web/src/map/MapView.tsx`:
      the presented state feeds `updater.update`, `follow.update`, `lastStateRef` (3D model) and
      `window.__SANTA_HEADING__`; reset the presenter when the map/journey is re-attached

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T011 [P] Add e2e `apps/web/e2e/natural-turns.spec.ts` (reuse helpers in
      `apps/web/e2e/fixtures.ts`, `route.ts`, and the preview-time approach of existing specs):
      pick a stop with a ≥ 60° course change, step the preview clock in 1 s increments from 3 s
      before arrival to 30 s after departure and assert `__SANTA_STATE__.headingDeg` never jumps > 30°; on the 3D globe mid-arc assert `__SANTA_MODEL__.bankDeg` non-zero and ≤ 15 and 0
      while parked
- [x] T012 Update docs: `README.md` feature list if it describes Santa's motion; cross-reference
      in specs/003 or 005 only if they state the old at-stop heading rule
- [x] T013 Add a cost check in `packages/santa-core/src/journey/state.test.ts`: after the first
      call, 10 000 `getJourneyState` samples across the night on a 340-stop fixture complete in
      under 200 ms (guards SC-007's per-frame budget); real-device fps stays a manual check
- [x] T014 Run `pnpm format:check && pnpm verify && pnpm build`, then the e2e suite on the composed
      stack (`docker compose up -d --build --wait && pnpm e2e`); walk through quickstart.md manual
      checks where possible

## Dependencies & Execution Order

- T001 → T002 → T003 → T004, T005 (T004 and T005 both edit core tests; run sequentially) → T006
- US2 (T007) depends on T003 (`bankDeg` exists).
- US3: T008 depends on T003; T009 independent of core (only types), T010 depends on T009.
- T011 depends on T003, T007, T010. T012-T014 last.

## Parallel Opportunities

- T006 and T009 can run alongside T004/T005 (web vs core files).
- T007 and T009 touch different web files.

## Implementation Strategy

MVP = Phases 2-3 (smooth turns everywhere). Then banking (US2), then Pole/time-jump polish (US3),
then e2e and verification. Each phase leaves all tests green.

## Phase 7: Convergence

- [X] T015 Add an absolute arc radius limit `ARC_HARD_MAX_RADIUS_KM = 150` in `packages/santa-core/src/journey/leg.ts` (legs whose gentle radius would exceed it pivot instead), with a test in `leg.test.ts`, per FR-005 (partial)
- [ ] T016 Run an independent reviewer sub-agent on commit ec03d79 (e2e spec, cost guard, boundary tests, presenter NaN guard, README) and fix verified issues, per Constitution (Development Workflow: per-task review) (partial)
- [X] T017 Sync `specs/006-natural-turns/contracts/core-api.md` (exports `MAX_TURN_DEG_PER_S`, `pivotHeadingDeg`, `densifyLegGeometry`, `Pivot`, `DepartureArc`) and `data-model.md` (Pivot `turnDeg`, sub-0.5° turns get a short pivot, speed-aware radius and hard cap) with the code, per plan: data model / contracts (partial)
