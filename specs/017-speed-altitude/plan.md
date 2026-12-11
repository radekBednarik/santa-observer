# Implementation Plan: Speed and Altitude Readouts

**Branch**: `017-speed-altitude` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/017-speed-altitude/spec.md`

## Summary

Show the gift-bringer's speed (km/h) and altitude (m) in the journey summary panel while he is on
the way. Both are storytelling values derived from the existing timing: each flight part (take-off
to the next landing, a pit stop splitting a leg in two) eases up from 0 to a cruise value and back
down to 0, with a 2-minute (or a third of the part) ease-in-ease-out ramp; air drops dip both values
to 60% / 70%. Cruise speed is the even map speed of the leg; cruise altitude is 10 m per km of the
leg's path, clamped to 300..10,000 m.

Technical approach (research.md): a pure `flightReadout` in `packages/santa-core` (new
`journey/flight.ts`) computes the raw values from the leg's timing and geometry; `getJourneyState`
adds them as a `flight` field (R1), so the panel's once-per-second snapshot, the text-only view and
the e2e debug state all carry the same numbers. `apps/web` formats them (`formatSpeed`,
`formatAltitude`, rounded to 10) and the `InfoPanel` renders two rows (R4). Map movement and the 3D
model are untouched.

## Technical Context

**Language/Version**: TypeScript 6 (strict), React 19 SPA (Vite 8)

**Primary Dependencies**: existing only (zustand, MapLibre, three.js untouched). No new dependency.

**Storage**: N/A (derived values, no data change)

**Testing**: Vitest (santa-core unit tests for the profile, apps/web tests for format and panel);
Playwright e2e spec against the docker compose stack reading `window.__SANTA_STATE__.flight`

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; Raspberry Pi 5 host

**Project Type**: pnpm/Turborepo monorepo: `packages/santa-core`, `apps/web`

**Performance Goals**: `getJourneyState` stays O(log n) per frame: the readout adds O(1) arithmetic
and a memoised per-leg air-drop lookup (R3)

**Constraints**: pure, clock-injected core (Constitution I); both views read the same panel (II);
no change to position, timing, gifts or refreshments (FR-010, SC-005)

**Scale/Scope**: 341 legs, ~12 refreshments, two gift-bringers; two panel rows

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|-----------|--------|-----|
| I. Deterministic, time-driven | PASS | `flightReadout` is a pure function of (route, year, instant) via `getJourneyState`; no randomness, no new data. |
| II. One journey, two views | PASS | The readouts live in the summary panel, which is the same component in 2D, 3D and the text-only view. Map label and 3D height are out of scope by the user's interview choice (spec Decisions). |
| III. Test-first critical paths | PASS | TDD for the profile (ramps, parts, pit stops, air-drop dip, clamping, purity) and the formatter; panel test for rows and order; one e2e spec, no timing assertions. |
| IV. Reuse, secure deps | PASS | No new dependency; `Intl.NumberFormat` and existing leg geometry reused. |
| V. Pi, containers | PASS | Client-only change. |
| VI. Simplicity, browsers, fps | PASS | One small module and two rows; no per-frame rendering work added. |

Post-design re-check: PASS (one recorded workflow deviation, see Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/017-speed-altitude/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── flight-readout.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── journey/flight.ts          # NEW: flightReadout, ease, cruise rules (pure)
├── journey/flight.test.ts     # NEW
├── journey/state.ts           # JourneyState.flight added in every phase
├── journey/state.test.ts      # flight field per phase
├── refreshment/times.ts       # airDropOnLeg (memoised, like pitStopOnLeg)
└── index.ts                   # exports

apps/web/src/
├── panels/format.ts           # formatSpeed, formatAltitude
├── panels/format.test.ts
├── panels/InfoPanel.tsx       # Speed and Altitude rows after "Arrives in"
├── panels/InfoPanel.test.tsx
└── map/turnPresenter.test.ts  # fixture gains `flight`

apps/web/e2e/
└── flight-readout.spec.ts     # NEW: cruise, parked
```

**Structure Decision**: domain logic in `packages/santa-core/src/journey/` beside the other journey
state; presentation in `apps/web/src/panels/`. No new package.

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected because |
|-----------|-----|--------------------------------------|
| Independent review per phase instead of per task | Tasks are 1-3 small edits each (17 tasks, ~5 files); a phase diff gives the reviewer the whole behaviour to check | 17 separate reviews of a few lines each would cost much more and see less context |
