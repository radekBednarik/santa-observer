# Implementation Plan: Render CPU Budget

**Branch**: `019-render-cpu-budget` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/019-render-cpu-budget/spec.md`

## Summary

Cut the browser processor work the app does while the journey animates, without changing what
the visitor sees. Three candidate changes, each kept only if it saves at least 10 % of measured
processor time (main thread plus map workers): (1) a frame gate in the journey ticker and the
snowfall that caps updates at 60 fps (30 in low quality) while gestures stay uncapped; (2) the
flown path split into a rarely-changing "flown legs" line and a short "current leg" line, with
the glow only updated while visible; (3) Santa's flat marker as a MapLibre DOM marker instead of
a symbol layer fed new GeoJSON every frame. A repeatable measurement command (Playwright + CDP
trace) produces the numbers; the prototype already shows upper bounds of about -38 % (cap, simulated 144 Hz
display), -18 % / -30 % (path, 2D / 3D) and -56 % (marker, 2D) (research R1).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 26 for the measurement script (ES module)

**Primary Dependencies**: maplibre-gl 6.20 (Marker, GeoJSON sources), React 19, three.js 0.187
(unchanged), Playwright (existing dev dependency) for the measurement

**Storage**: N/A

**Testing**: Vitest (frame gate, ticker gating, core path parts, updater, marker helpers),
Playwright e2e (existing suite, adjusted for the removed `santa` layer), the measurement command
(not a gate: timing-based, Constitution III)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop and mobile)

**Project Type**: web application (pnpm monorepo: `apps/web`, `packages/santa-core`)

**Performance Goals**: journey updates at most 60/s (30/s in low quality); at least 10 % less
processor time per kept change; 60 fps on a recent laptop (constitution VI)

**Constraints**: near-identical visuals; no new runtime dependency; no tests that depend on
animation timing

**Scale/Scope**: about 10 source files in `apps/web/src`, one core module, one new script folder

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Deterministic simulation | The new core function is pure in `(route, year, instant, step)`; the gate takes injected times | Pass |
| II. 2D/3D parity | Cap and path apply to both views; the marker is the flat marker used in 2D and on the globe when the 3D figure is not shown | Pass |
| III. Test-first | TDD for the frame gate, ticker gating, `travelledPathParts`, the updater's split redraws and the marker helpers; no timing tests (the measurement is a tool, not a test) | Pass |
| IV. Reuse, secure deps | No new dependency: MapLibre `Marker`, Playwright and CDP already present | Pass |
| V. Pi first, Workers second | Browser-only change; no server, image or Worker change | Pass |
| VI. Simplicity, browsers | Plain `requestAnimationFrame` gating; works in all target browsers; directly serves the 60/30 fps target | Pass |

Post-design re-check (after Phase 1): unchanged, all pass. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/019-render-cpu-budget/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── results.md           # measured before/after numbers (implementation)
├── contracts/
│   └── perf-cli.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/journey/
├── path.ts              # + travelledPathParts (flown legs + current leg)
└── path.test.ts

apps/web/
├── package.json         # + "perf" script (node scripts/perf/measure.ts)
├── vitest.config.ts     # + scripts/**/*.test.ts
├── scripts/perf/
│   ├── measure.ts       # measurement command (contracts/perf-cli.md)
│   ├── trace.ts         # trace summary and median
│   └── trace.test.ts
└── src/
    ├── app/
    │   ├── frameGate.ts         # new: cadence-keeping frame gate
    │   ├── frameGate.test.ts
    │   ├── ticker.ts            # gate in the loop, setMaxFps, reset on visibility
    │   └── ticker.test.ts
    ├── festive/Snowfall.tsx     # gate at 60
    └── map/
        ├── MapView.tsx          # cap from quality; split path sinks; Santa marker
        ├── updateMap.ts         # split path redraw rules
        ├── updateMap.test.ts
        ├── layers.ts            # head sources/layers; santa layer removed; marker helpers
        ├── layers.test.ts
        ├── santaMarker.ts       # new: DOM marker wrapper (size, opacity, picture, visibility)
        └── santaMarker.test.ts
```

**Structure Decision**: existing monorepo layout; pure logic in `packages/santa-core` (path parts)
and small pure modules in `apps/web/src` (frame gate, marker helpers), wiring in `MapView.tsx`.

## Complexity Tracking

No violations.
