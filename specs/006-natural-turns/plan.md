# Implementation Plan: Natural Turns Between Stops

**Branch**: `006-natural-turns` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/006-natural-turns/spec.md`

## Summary

Replace the instant heading switch at each stop with a **departure arc**: every leg after the
first starts with a circular turn (radius scaled to the leg, capped) from the arrival heading at
the previous stop onto the great circle to the next stop, then follows that great circle (a
sphere version of a Dubins "turn, then straight" path, research R1-R2). Leg geometry is
year-independent and cached per route in `@santa/core` (R3). `getJourneyState` samples it at
constant speed along the curved leg, so arrival times are unchanged (R4); heading is the path
tangent, held through the stop, and kept at the arrival heading after landing at the Pole (R5,
R6). A new pure `bankDeg` field gives a lean derived from the arc, ramped in and out (R7).
`travelledPath` draws the arcs (R8). In the web app a small display presenter eases heading and
bank after time jumps without touching the pure core (R9), and the 3D sleigh rolls by `bankDeg`
(R10).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 for tooling

**Primary Dependencies**: existing `@turf/bearing`, `@turf/destination`, `@turf/distance`,
`@turf/helpers` (core); React 19, MapLibre GL JS, three.js (web). **No new dependencies.**

**Storage**: N/A

**Testing**: Vitest (leg geometry, journey state continuity across all stops of the real route,
path, presenter easing, model roll), Playwright e2e (smooth heading across a stop in preview,
bank exposed by the 3D model)

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; Nginx container on
Raspberry Pi 5 (arm64)

**Project Type**: web application (pnpm/Turborepo monorepo: `apps/web`, `packages/*`)

**Performance Goals**: 60 fps laptop / ≥ 30 fps mid-range phone (SC-007). Geometry built once per
route (341 legs, each a short bisection); per frame one binary search plus O(1) sampling.

**Constraints**: arrival times, dwell, phases, gift counts unchanged (FR-007); arc ends within
the first quarter of each leg's flight (SC-003); state stays a pure function of
`(route, year, instant)` (Constitution I)

**Scale/Scope**: 1 new core module (`journey/leg.ts`), changes to `journey/state.ts`,
`journey/path.ts`; 1 new web module (`map/turnPresenter.ts`), small changes to
`MapView.tsx`, `placement.ts`/`sleighLayer.ts`, `ticker.ts` debug types

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                         | Status                    | Notes                                                                                                                                                                                                                                              |
| --------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Deterministic simulation       | Pass                      | Arc geometry, heading and bank are pure functions of `(route, year, instant)`, computed in `@santa/core`. The time-jump easing (FR-010) is display-only state in the web view, explicitly outside the simulation, and converges to the pure value. |
| II. 2D/3D parity                  | Pass (recorded exclusion) | Both views consume the same `JourneyState` (position, heading, path). Bank is 3D-only; spec FR-012 records why (flat top-down 2D marker).                                                                                                          |
| III. Test-first on critical paths | Pass                      | TDD for leg geometry (tangency, arrival, scaling, U-turn, zero turn, poles, antimeridian), journey continuity over the full real route, path, presenter. Model roll wiring is glue with one unit test of the sign.                                 |
| IV. Maintained, secure deps       | Pass                      | No new dependency; reuses turf already in core.                                                                                                                                                                                                    |
| V. Pi, container-first            | Pass                      | Browser/core-only change.                                                                                                                                                                                                                          |
| VI. Simplicity, modern browsers   | Pass                      | One geometry module; no physics engine; easing is a rate limiter like the existing chase camera.                                                                                                                                                   |

Post-design re-check: Pass (no violations; Complexity Tracking empty).

## Key Design Decisions

See [research.md](./research.md) for rationale and alternatives.

1. **Leg shape** (R1, R2): arc of radius `r = min(ARC_FRACTION × legKm, max(R_MAX_KM, v / (0.9 × 30°/s)))` with
   `ARC_FRACTION = 0.05`, `R_MAX_KM = 40`; arc centre on the inside of the turn; exit angle found
   by bisection where the arc tangent equals the great-circle bearing to the next stop. No arc for
   the first leg, for turns under 0.5°, or for zero-length legs.
   1a. **Short hops** (R2a): legs whose arc would turn faster than 30°/s (flights of a few seconds)
   get a smoothstep pivot in place during the end of the preceding stop instead of an arc.
2. **Timing** (R4): constant speed along `arcKm + straightKm` over the unchanged flight window.
3. **Heading** (R5): arc tangent on the arc, great-circle bearing to the next stop on the straight
   part, arrival heading of the incoming leg while parked and after returning.
4. **Pole meridian** (R6): a position exactly at a pole takes the longitude of the leg's other
   end, so "north" stays the same world direction across take-off and landing.
5. **Bank** (R7): `bankDeg = sign × MAX_BANK_DEG × smoothstep ramp` over the first and last
   `BANK_RAMP_DEG` (15°) of turn angle, scaled down for turns smaller than two ramps.
6. **Path** (R8): leg densification includes arc points every `7.5° × stepKm / 100` of turn (12 segments for 90° at the default step), at most `stepKm` apart.
7. **Time-jump easing** (R9): web presenter rate-limits displayed heading to 720°/s and bank to
   60°/s; during normal playback the pure values are reached every frame.
8. **3D roll** (R10): `team.root.rotation.z = bankDeg` (radians), forward axis of the model.

## Project Structure

### Documentation (this feature)

```text
specs/006-natural-turns/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   └── core-api.md      # Phase 1: @santa/core and debug-hook changes
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── journey/
│   ├── leg.ts           # NEW: departure-arc leg geometry, cached per route
│   ├── leg.test.ts      # NEW
│   ├── state.ts         # sample leg geometry; heading/bank; pole meridian
│   ├── state.test.ts
│   ├── path.ts          # densify legs with arcs
│   └── path.test.ts
└── index.ts             # export new types/constants

apps/web/src/
├── map/
│   ├── turnPresenter.ts       # NEW: display easing after time jumps
│   ├── turnPresenter.test.ts  # NEW
│   ├── MapView.tsx            # route frames through the presenter
│   └── model/
│       ├── sleighLayer.ts     # roll the team by bankDeg; expose bankDeg
│       └── ...
└── app/ticker.ts              # debug types (__SANTA_MODEL__.bankDeg)

apps/web/e2e/
└── natural-turns.spec.ts      # NEW
```

**Structure Decision**: Simulation changes live in `packages/santa-core` (shared by both views,
Constitution II); the web app only adds display easing and the 3D roll.

## Complexity Tracking

No violations.
