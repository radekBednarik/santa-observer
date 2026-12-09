# Implementation Plan: Day and Night on the Map – Time-Accurate Terminator and Sunlight

**Branch**: `015-day-night-terminator` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/015-day-night-terminator/spec.md`

## Summary

Show the real day and night on both the 2D map and the 3D globe, for the displayed instant (live or
preview): a soft twilight gradient from sun elevation 0° to −18°, the night side darkened with
city lights, the day side lifted on the night map, labels/borders/gifts/markers dimmed at night,
the Christmas-lights glow stronger at night, the 3D models lit from the true sun direction, and the
globe's atmosphere halo bright on the sunlit limb.

Technical approach (research.md): a pure sun ephemeris in `@santa/core`; a MapLibre **custom
WebGL layer** that shades every pixel from its sun elevation, using MapLibre's own
`createTileMesh` + `projectTile` prelude so the same mesh works in mercator and globe and covers
the poles; two instances (base under borders, top above labels) so labels dim less than imagery;
feature-state / properties / `line-gradient` for per-feature dimming and glow; per-frame light
direction and strength for the three.js models; the style `light` drives the atmosphere's sun.

## Technical Context

**Language/Version**: TypeScript 6 (strict), React 19 SPA (Vite 8)

**Primary Dependencies**: MapLibre GL JS 6.20 (existing; custom layer, `createTileMesh`,
`setLight`, `line-gradient`), three.js 0.187 (existing), `@santa/core` (existing). No new
dependency.

**Storage**: N/A (one static texture asset)

**Testing**: Vitest (unit, TDD for the sun, daylight, lighting, gradient, plan, tick, features),
Playwright e2e on the compose stack (pixel sampling day vs night, subsolar debug attribute, no
city-lights request in low quality)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop, mobile); served from a
Raspberry Pi 5 container

**Project Type**: web application (pnpm + Turborepo monorepo; `apps/web`, `packages/santa-core`)

**Performance Goals**: 60 fps laptop / 30 fps mid-range phone (FR-020). Shading = 1 draw call per
layer instance per world copy (2 in globe, ≤ 6–14 in 2D world view), ~16.6k vertices, a trivial
fragment shader. Per-feature updates once per minute (high) / five minutes (low).

**Constraints**: time-driven (Constitution I); three.js modules not imported from the 2D bundle
(memory gotcha), so the day/night layer is plain WebGL2; MapLibre's globe at the pole (specs/014
`poleConstrain`); `.specify/feature.json` is gitignored.

**Scale/Scope**: ~8 new source files (`packages/santa-core/src/sun`, `apps/web/src/map/daynight`),
1 texture, edits to `layers.ts`, `MapView.tsx`, `sleighLayer.ts`, the four model builders,
`projection.ts`, `config.ts` (+ config plumbing), `useMaplibre.ts` (attribution); 1 new e2e spec.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                         | Status | Notes                                                                                                                                                                                                                                |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I. Deterministic, time-driven     | PASS   | Sun position is a pure function of the displayed UTC instant from the injected clock; no hidden state. Tests use fixed instants.                                                                                                     |
| II. 2D/3D parity                  | PASS   | Same sun from `@santa/core`; the same shading layer in both projections; markers dim in 2D, models are lit in 3D. Directional model light is 3D-only because 2D has flat pictures (recorded in spec Assumptions).                    |
| III. Test-first on critical paths | PASS   | TDD for ephemeris (fixtures from Astronomy Engine), daylight, model lighting, atmosphere light inversion, glow gradient, shading plan, tick, features. WebGL/three.js wiring is third-party drawing; e2e checks the deployed result. |
| IV. Reuse, secure deps            | PASS   | No new dependency; MapLibre's public APIs reused. Ephemeris is 30 lines of textbook maths (justified in R1). The city-lights image is NASA public domain, self-hosted, attributed, configurable.                                     |
| V. Pi 5, container-first          | PASS   | One static asset (~220 KB); no server change beyond an optional config field.                                                                                                                                                        |
| VI. Simplicity, modern browsers   | PASS   | WebGL2 is already required for 3D; the 2D map's MapLibre 6 also uses WebGL2. One custom layer class, two instances.                                                                                                                  |

Post-design re-check: PASS (no violations; Complexity Tracking empty).

## Project Structure

### Documentation (this feature)

```text
specs/015-day-night-terminator/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/daynight.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── sun/
│   ├── sun.ts               # sunPosition, sunElevationDeg, daylight, daylightAt (pure)
│   └── sun.test.ts          # fixtures from Astronomy Engine (SC-001)
└── index.ts                 # exports

apps/web/
├── public/textures/night-lights.jpg   # NASA Black Marble 2016 city-lights mask (new)
├── src/services/config.ts             # nightLightsUrl, nightLightsAttribution
├── src/map/daynight/                  # three.js-free (safe for the 2D bundle)
│   ├── shading.ts(+test)              # ShadingPlan per basemap/quality (R5, R11)
│   ├── tick.ts(+test)                 # daylightBucket (R10)
│   ├── glow.ts(+test)                 # glowGradient for travelled-glow (R7)
│   ├── atmosphere.ts(+test)           # lightPositionForSun (R9)
│   ├── modelLighting.ts(+test)        # ModelLighting (R8)
│   └── dayNightLayer.ts               # custom WebGL2 layer (R3, R4), not unit-tested
├── src/map/layers.ts                  # daylight props, feature-state, lineMetrics, opacity exprs
├── src/map/MapView.tsx                # add the two layers, daylight tick, setLight
├── src/map/model/sleighLayer.ts       # per-frame model lighting, gift dimming
├── src/map/model/{home,stable,jezisek}Model.ts  # expose lights
└── e2e/daynight.spec.ts               # new
```

**Structure Decision**: Pure sun maths in the shared core package; map-side helpers in a new
`map/daynight` folder free of three.js; the model lighting maths is pure and lives there too (it
only returns numbers), and only `sleighLayer.ts` applies it to three.js lights.

## Complexity Tracking

No violations.
