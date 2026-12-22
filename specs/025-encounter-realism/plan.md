# Implementation Plan: Believable Encounters and a Real Close-Up

**Branch**: `025-encounter-realism` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/025-encounter-realism/spec.md`

## Summary

The automatic close-up now drives three things from one controller: the map zoom (+1 level), the drawn
team length (up to 50 % of the shorter screen side) and the camera aim (the scene in the air, not the
ground point). The parallel-world visitor is scaled by one shared ratio derived from head size, and the
visiting Santa gets the loaded reindeer. Jet trails are tubes rebuilt from the wingtips' past poses,
which are pure functions of journey time. Birds and angels share one wing that bends along its span.

## Technical Context

**Language/Version**: TypeScript 6 (strict, `noUncheckedIndexedAccess`), Node 26

**Primary Dependencies**: React, MapLibre GL JS, three.js. No new dependency.

**Storage**: N/A (route data unchanged)

**Testing**: vitest units, Playwright e2e against the compose stack, screenshots for review

**Target Platform**: modern browsers; Raspberry Pi 5 container and Cloudflare Workers

**Project Type**: pnpm monorepo web app (`apps/web` only)

**Performance Goals**: 60 fps laptop / 30 fps phone; no measurable cost outside events

**Constraints**: modules used by the 2D bundle (follow.ts, closeUp.ts) must not import three.js; vertex
updates happen only for figures on screen

**Scale/Scope**: 7 encounter kinds and 2 refreshment kinds for 2 gift-bringers

## Constitution Check

| Principle                    | Check                                                                                                                | Status |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Deterministic simulation  | Poses and trails are pure functions of the encounter's elapsed time; only cosmetic wing beats use real time, as today | PASS   |
| II. 2D/3D parity             | Presentation of the 3D figures only; the spec records why 2D is out of scope                                          | PASS   |
| III. Test-first              | TDD for close-up controller, aim, size, proportions, scene fit, trail path, wing curve; no timing tests               | PASS   |
| IV. Dependencies             | None added                                                                                                           | PASS   |
| V. Pi first / Workers second | Static assets only                                                                                                   | PASS   |
| VI. Simplicity               | One controller, one wing, one trail module; `refreshmentZoom.ts` is renamed and extended, not duplicated              | PASS   |

Post-design re-check: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/025-encounter-realism/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/close-up.md
└── tasks.md (speckit-tasks)
```

### Source Code (repository root)

```text
apps/web/src/map/
├── closeUp.ts (+test)              # was refreshmentZoom.ts: zoom and enlargement of a close-up
├── closeUpScene.ts (+test)         # per scene: share of the screen and focus point; size; camera aim
├── follow.ts (+test)               # aims at the scene, exposes the close-up to the 3D layer
├── MapView.tsx                     # passes the close-up from follow to the layer
└── model/
    ├── bendyWing.ts (+test)        # wing beat maths and a mesh that bends along its span
    ├── smokeTrail.ts (+test)       # trail path from past poses, tube mesh
    ├── encounterPose.ts (+test)    # jet weave, visitor scale and places, pose at any elapsed time
    ├── encounterModel.ts (+test)   # new wings, trails, reindeer of the visiting Santa
    ├── encounterScene.ts           # passes elapsed time and the reindeer
    ├── jezisekModel.ts, jezisekAnimation.ts, helperModel.ts, standModel.ts   # angels' wings
    └── sleighLayer.ts              # draws at the close-up size; lends the reindeer
apps/web/e2e/encounters.spec.ts, refreshments.spec.ts
```

**Structure Decision**: extend the specs/016 and 024 modules in place; pure maths in tested modules,
three.js wiring in the layer.

## Complexity Tracking

No violations.
