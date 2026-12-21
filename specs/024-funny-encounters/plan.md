# Implementation Plan: Funny Encounters on the Way

**Branch**: `024-funny-encounters` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/024-funny-encounters/spec.md`

## Summary

Seven kinds of funny mid-air encounter (fighter jet escort, UFO, parallel-dimension gift-bringer,
stork courier, space station, geese, party balloons), about one every two hours, placed by a seeded
planner into `route.json` like the specs/016 refreshments. `@santa/core` derives the encounter in
progress, its phase, the next one and the count as a pure function of `(route, instant)` and adds
it to `JourneyState`. The 3D sleigh layer poses small procedural three.js figures in the team's
model space (like the air-drop helper), the 2D map shows an icon next to the gift-bringer, the
info panel shows a caption headline, an "Encounters" fact (count + mystery countdown) that opens a
log dialog, the camera close-up is shared with refreshments and each kind has a synthesised sound.

## Technical Context

**Language/Version**: TypeScript 5.x (strict, `noUncheckedIndexedAccess`), Node 24 for scripts

**Primary Dependencies**: React 19, MapLibre GL JS (globe), three.js, valibot, zustand. No new
dependency.

**Storage**: `packages/route-data/data/route.json` (versioned data, routeVersion 2026.3 → 2026.4)

**Testing**: vitest (core, route-data, web units), Playwright e2e against the compose stack

**Target Platform**: Modern browsers; Raspberry Pi 5 container and Cloudflare Workers

**Project Type**: pnpm monorepo web app (`apps/web`, `packages/santa-core`, `packages/route-data`)

**Performance Goals**: 60 fps laptop / 30 fps phone; specs/019 render CPU budget unchanged when no
encounter is shown (figures are built lazily and hidden otherwise)

**Constraints**: info panel height unchanged (FR-016); deterministic (Constitution I): the
planner's randomness is a fixed seed in the generator, never at runtime

**Scale/Scope**: ~12 encounters per journey, 7 kinds, ≥3 caption variants per kind

## Constitution Check

| Principle                    | Check                                                                                                                                          | Status |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Deterministic simulation  | Encounters are versioned route data from a seeded generator; state is pure `(route, year, now)`; Ježíšek's times follow `scheduleShiftMinutes` | PASS   |
| II. 2D/3D parity             | Both views show the encounter (3D figure, 2D icon); panel and text-only view share the core state                                              | PASS   |
| III. Test-first              | TDD for planner (each kind ≥1, spacing, no overlap, themes), core state/phases, poses, zoom, cues, panel text; one e2e spec for both views     | PASS   |
| IV. Dependencies             | None added                                                                                                                                     | PASS   |
| V. Pi first / Workers second | Static assets only; no server change, no new asset types                                                                                       | PASS   |
| VI. Simplicity               | Mirrors the refreshment design; figures procedural (no model files)                                                                            | PASS   |

Post-design re-check: PASS (no new service or package; the zoom module is generalised, not
duplicated).

## Project Structure

### Documentation (this feature)

```text
specs/024-funny-encounters/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/encounters.md
└── tasks.md (speckit-tasks)
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── route/schema.ts, route/parse.ts      # EncounterSchema, cross-field rules
├── encounter/phases.ts                  # kinds, phases (arrive 30 / act 60 / leave 30)
├── encounter/times.ts                   # encounterTimes(route, year), encounterPoint
├── encounter/state.ts                   # encounterState(route, year, now)
└── journey/state.ts                     # JourneyState.encounter

packages/route-data/
├── scripts/encounterPlan.ts (+test)     # seeded planner, themes, captions
├── scripts/encounters.ts                # CLI: writes route.json (2026.4)
└── data/route.json

apps/web/src/
├── encounters/encounterText.ts (+test)  # captions, kind titles, countdown text
├── encounters/EncountersDialog.tsx      # the log
├── panels/InfoPanel.tsx, Summary.tsx    # headline, Encounters fact, total
├── map/encounterIcons.ts, encounterLayers.ts   # 2D icon overlay
├── map/model/encounterModel.ts          # procedural figures
├── map/model/encounterPose.ts (+test)   # pure poses per kind and phase
├── map/model/encounterScene.ts          # like refreshmentScene; wired in sleighLayer.ts
├── map/refreshmentZoom.ts, follow.ts    # close-up shared by refreshments and encounters
├── audio/encounterSounds.ts (+test)     # cues and synth, wired in useSleighBells.ts
└── e2e/encounters.spec.ts
```

**Structure Decision**: Follow the specs/016 refreshment layout one-to-one so each layer has one
obvious place for encounters.

## Complexity Tracking

No violations.
