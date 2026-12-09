# Implementation Plan: Floating Home – Santa's Sky Island and Ježíšek's Bethlehem Stable

**Branch**: `014-floating-home` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/014-floating-home/spec.md`

## Summary

Give the gift-bringer a home in the 3D globe: a floating snowy island at the North Pole with a
house, garage and stables (Santa), or a floating cloud island with a nativity stable, the Star of
Bethlehem and a lantern glow (Ježíšek). Before departure and after the return the team is parked
there; a 12 s roll-out ends exactly at departure and a 12 s landing starts at the return. The home
stays as a landmark during the journey. The 2D map gets a flat home picture.

Technical approach (research.md): draw the home inside the existing three.js sleigh custom layer
in a **home frame** – the model matrix of the flying team at the home point with the departure
heading – so the roll-out's last pose is exactly the flight pose. Phase, choreography and ambient
animation are pure, unit-tested functions of the journey instant and real time; the three.js
builders only copy numbers onto objects.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19 SPA (Vite)

**Primary Dependencies**: three.js (existing), MapLibre GL JS (existing), `@santa/core` (existing). No new dependency.

**Storage**: N/A

**Testing**: Vitest (unit: phase, layout, choreography, ambient animation, home frame, 2D feature), Playwright (e2e on the compose stack: parked / mid-roll-out / flight / landing / Ježíšek / 2D picture)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop, mobile); served from Raspberry Pi 5 container

**Project Type**: web application (pnpm + Turborepo monorepo; `apps/web`, `packages/santa-core`)

**Performance Goals**: 60 fps laptop, 30 fps mid-range phone with the home in view (FR-017); ≤ 40 extra draw calls for Santa's home (≤ 20 for Ježíšek's), guarded by unit tests; per frame only small pose objects and clip matrices are allocated, as in the existing draw path (the gift pool stays allocation-free, specs/007 FR-019)

**Constraints**: time-driven (Constitution I); no downloaded models (FR-016); 3D modules never imported from the 2D bundle (memory gotcha)

**Scale/Scope**: ~8 new source files in `apps/web/src/map/home` and `map/model`, 2 SVG pictures, edits to `sleighLayer.ts`, `MapView.tsx`, `layers.ts`; 1 new e2e spec

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Deterministic, time-driven | PASS | Home phase and choreography are pure functions of (journey instant, departure, return, reduced motion); ambient motion uses real time only for decoration, like the gallop. |
| II. 2D/3D parity | PASS | 3D home + 2D home picture for both bringers; roll-out animation is 3D-only, recorded in spec Clarifications (flat 2D has no lift-off). |
| III. Test-first on critical paths | PASS | TDD for `homePhase`, `homeFrame`, `homeLayout`, `choreography`, `homeAnimation`, `homeFeature`; three.js builders and layer wiring are third-party drawing (only part names tested, as `sleighModel.test.ts`); e2e covers the deployed stack. |
| IV. Reuse, secure deps | PASS | No new dependency. |
| V. Pi 5, container-first | PASS | Static assets only; no server change. |
| VI. Simplicity, modern browsers | PASS | Same layer, same renderer; merged geometries keep draw calls low. |

Post-design re-check: PASS (no violations; Complexity Tracking empty).

## Project Structure

### Documentation (this feature)

```text
specs/014-floating-home/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/home-ui.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/
├── public/icons/
│   ├── home.svg                 # 2D picture: Santa's house (new)
│   └── stable.svg               # 2D picture: Ježíšek's stable (new)
├── src/map/
│   ├── home/                    # pure, three.js-free (safe for the 2D bundle)
│   │   ├── homePhase.ts(+test)  # parked | leaving | away | landing
│   │   ├── homeFrame.ts(+test)  # home point + departure heading for a bringer route
│   │   ├── homeLayout.ts(+test) # island, buildings, stalls, garage, yard, rest spots
│   │   ├── choreography.ts(+test) # poses per phase/progress
│   │   └── homeAnimation.ts(+test) # smoke, bulbs, elves, idle sway
│   ├── model/
│   │   ├── homeModel.ts(+test)  # three.js: Santa's island compound (parts named)
│   │   ├── stableModel.ts(+test) # three.js: Ježíšek's cloud island stable (parts named)
│   │   └── sleighLayer.ts       # draws home scene in the home frame; poses the team
│   ├── layers.ts(+test)         # home source/layer, homeFeature, applyBringerStyle
│   └── MapView.tsx              # getHome option, __SANTA_HOME__, data-home*, home visibility
└── e2e/home.spec.ts             # new
```

**Structure Decision**: web app in the existing monorepo; pure logic under `src/map/home/` so the
2D bundle can import `homeFeature` helpers without pulling three.js; three.js builders next to the
other model builders in `src/map/model/`.

## Complexity Tracking

None.
