# Tasks: Speed and Altitude Readouts

**Input**: Design documents from `/specs/017-speed-altitude/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/flight-readout.md, quickstart.md

**Tests**: Required for the profile and formatting (Constitution III, TDD: write the test, see it
fail, then implement).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new package or dependency (plan.md).

## Phase 2: Foundational (blocking)

- [X] T001 Write failing tests in `packages/santa-core/src/journey/flight.test.ts` for the core of `flightReadout` (contracts/flight-readout.md): `GROUNDED` is `{ speedKmh: 0, altitudeM: 0 }` and frozen; values are 0 at `elapsedMs = 0` and `elapsedMs = legMs`; mid-leg of a long leg (2,000 km, 1 h) gives exactly the cruise speed `legKm / (legMs / 3.6e6)` and altitude 10,000 m; cruise altitude is `clamp(10 · legKm, 300, 10,000)` ("300 m for the shortest legs ... up to 10,000 m"), e.g. 20 km → 300 m, 500 km → 5,000 m; ramp is `min(120 s, part / 3)` (at 60 s into a 1 h leg the value is between 0 and cruise, at 120 s it equals cruise; on a 30 s leg the value equals cruise at 10..20 s); never negative, never NaN
- [X] T002 Implement `packages/santa-core/src/journey/flight.ts`: `FlightReadout`, `GROUNDED`, constants (`MAX_RAMP_SECONDS = 120`, `ALTITUDE_M_PER_KM = 10`, `MIN_CRUISE_ALTITUDE_M = 300`, `MAX_CRUISE_ALTITUDE_M = 10_000`), smoothstep `ease`, and `flightReadout({ legKm, legMs, elapsedMs, pit?, airDrop? })` without the air-drop dip yet (research R2); make T001 pass
- [X] T003 Add `flight: FlightReadout` to `JourneyState` in `packages/santa-core/src/journey/state.ts`: `GROUNDED` in `pre-departure`, `returned`, `at-stop` and the pit-stop parked branch; `flightReadout(...)` in the in-flight branch with `legKm = leg.totalKm`, `legMs`, `elapsedMs` and the pit window `{ startMs: stopAt, durationMs: parkedMs }`; export `flightReadout`, `GROUNDED`, `FlightReadout` and the constants from `packages/santa-core/src/index.ts`; tests first in `packages/santa-core/src/journey/state.test.ts` (flight is GROUNDED per parked phase, positive mid-leg, cruise speed equals leg.totalKm / flown hours)
- [X] T004 Update the `JourneyState` fixture in `apps/web/src/map/turnPresenter.test.ts` with `flight: GROUNDED` (typecheck)

**Review**: after each phase, an independent reviewer sub-agent reviews that phase's diff with the task context (each task is 1-3 small edits, so a phase is the review unit; max 3 rounds, plan.md Complexity Tracking).

**Checkpoint**: core readout available in every snapshot and in `window.__SANTA_STATE__`.

## Phase 3: User Story 1 – Speed (P1) MVP

**Goal**: "Speed" row in the summary panel. **Independent test**: mid-leg shows the leg speed rounded
to 10 km/h; at a stop "0 km/h".

- [X] T005 [P] [US1] Tests first in `apps/web/src/panels/format.test.ts`: `formatSpeed(23_144, 'en-US') === '23,140 km/h'`, `formatSpeed(4, 'en-US') === '0 km/h'`, `formatSpeed(147_811, 'en-US') === '147,810 km/h'`, `formatSpeed(-0)`/`NaN` → `'0 km/h'`, de-DE separator; then implement `formatSpeed(kmh, locale?)` in `apps/web/src/panels/format.ts` (nearest 10, `Intl.NumberFormat`)
- [X] T006 [US1] Add the "Speed" row (`data-testid="info-speed"`) right after "Arrives in" in `apps/web/src/panels/InfoPanel.tsx`; test in `apps/web/src/panels/InfoPanel.test.tsx` that it shows `formatSpeed(snapshot.flight.speedKmh)` in flight and `0 km/h` at a stop, and that it sits between "Arrives in" and "Stops visited"; find the value through its `<dt>` label (FR-012)
- [X] T007 [US1] Pit-stop test in `packages/santa-core/src/journey/flight.test.ts`: a leg with a pit window has two parts, both values 0 inside the window and at its edges, each part ramps on its own, cruise speed uses flown time `legMs - pit.durationMs` (spec Edge Cases "Leg with a pit stop")

## Phase 4: User Story 2 – Altitude (P2)

**Goal**: "Altitude" row. **Independent test**: long leg cruises at 10,000 m, short hop lower and
≥ 300 m, 0 m parked.

- [X] T008 [US2] Tests first in `apps/web/src/panels/format.test.ts`: `formatAltitude(8_347, 'en-US') === '8,350 m'`, `formatAltitude(0) === '0 m'`, `formatAltitude(10_000, 'en-US') === '10,000 m'`; implement `formatAltitude(m, locale?)` in `apps/web/src/panels/format.ts`
- [X] T009 [US2] Add the "Altitude" row (`data-testid="info-altitude"`) right after "Speed" in `apps/web/src/panels/InfoPanel.tsx`; extend `apps/web/src/panels/InfoPanel.test.tsx` for value and order
- [X] T010 [US2] Test in `packages/santa-core/src/journey/flight.test.ts`: a short hop cruises lower than a long leg and at least 300 m; altitude rises monotonically during the climb and falls monotonically during the descent (sampled every second)

## Phase 5: User Story 3 – Air-drop dip (P3)

**Goal**: speed and altitude dip during air drops. **Independent test**: mid-air-drop both below
cruise and above 0; after it, back at cruise.

- [X] T011 [US3] Tests first in `packages/santa-core/src/journey/flight.test.ts`: with `airDrop = { startMs, durationMs: 120_000 }` mid-leg, during the 70 s hold speed is exactly 60% and altitude 70% of cruise; at 12.5 s into fly-in between cruise and the dip; after `startMs + 120 s` back at cruise; an air drop overlapping the climb never gives a value above the ramp alone (FR-008 "the lower of the two effects")
- [X] T012 [US3] Implement the dip in `packages/santa-core/src/journey/flight.ts` (`AIR_DROP_SPEED_FACTOR = 0.6`, `AIR_DROP_ALTITUDE_FACTOR = 0.7`, fly-in/fly-away seconds from `AIR_DROP_PHASES`, combined with `min`, research R3)
- [X] T013 [US3] Add memoised `airDropOnLeg(route, leg)` to `packages/santa-core/src/refreshment/times.ts` (test in `packages/santa-core/src/refreshment/times.test.ts`), export it, and pass `{ startMs: startInLegMs(drop, legMs), durationMs: drop.durationSeconds * 1000 }` from the in-flight branch of `packages/santa-core/src/journey/state.ts`; state test: at an air drop's drinking phase with the real fixture route, `flight.speedKmh` is below the leg's cruise speed

## Phase 6: Polish & cross-cutting

- [X] T014 [P] Journey-wide property test in `packages/santa-core/src/journey/state.test.ts` against the shipped route (`packages/route-data/data/route.json`) or the fixture: sampled every second around several legs, flight parts ≥ 30 s never change a value by more than 20% of cruise per second (SC-004), values are 0 whenever `phase === 'at-stop'` (SC-003), and adding `flight` leaves the other fields unchanged (SC-005, compare against expected positions in existing tests)
- [X] T015 e2e spec `apps/web/e2e/flight-readout.spec.ts` (quickstart A, B): cruise mid-leg shows `info-speed` matching `__SANTA_STATE__.flight.speedKmh` rounded to 10 within the snapshot lag and a non-zero `info-altitude`; during a delivery both rows read `0 km/h` / `0 m`; run it against `docker compose up -d --build`
- [X] T016 Check the phone bottom sheet with the two extra rows (`apps/web/e2e/mobile.spec.ts` at 360 and 412 px still passes; adjust `apps/web/src/styles` only if it overflows)
- [X] T017 Run `pnpm verify`, `pnpm format:check` and the full e2e suite alone; record results in quickstart.md (SC-006: no per-frame rendering work is added, so the frame rate is unchanged by construction; note it there)

## Dependencies

- T001 → T002 → T003 → T004 (foundation) → all stories.
- US1 (T005–T007), US2 (T008–T010) and US3 (T011–T013) each depend only on the foundation;
  T006 and T009 touch the same file, so do them in order.
- Polish (T014–T017) after all stories.

## Parallel examples

- T005 and T008 (both `format.ts`, but independent functions) can be drafted together; T007, T010
  and T011 are independent test additions in `flight.test.ts`.

## Implementation strategy

MVP = foundation + US1 (speed row). Then US2 (altitude row), US3 (dip), polish. One commit per phase, each after its independent review.
