# Implementation Plan: Eggnog Refreshments – Pit Stops and Air Drops

**Branch**: `016-eggnog-refreshments` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/016-eggnog-refreshments/spec.md`

## Summary

Give the gift-bringer about a dozen refreshments on his night: pit stops at elf (or angel) stands on
land, where he lands beside a hut, drinks for 140 s and takes off, and air drops over water, where an
elf biplane (or two angels) lowers a basket to the sleigh while he keeps flying. Delivery arrival
times never change. The info panel tells what is happening, what comes next and counts the mugs; the
globe camera eases in while following; synthesised sounds accompany it.

Technical approach (research.md): refreshments are versioned, validated route data generated once by
a script from the route's existing land spans (R1, R2, R5). `getJourneyState` folds pit stops into a
leg's timing (even speed-up, parked at the stand) and gains a pure `refreshment` state (R3, R4), so
both views, the store, audio and e2e read the same thing. The 3D sleigh layer draws stands in their
own scene and the helper and mug inside the team scene, posed by pure functions (R6). The 2D view adds
GeoJSON symbol and line layers (R7). Follow gets a per-frame auto zoom (R8); audio a synthesised drone
and sip (R9).

## Technical Context

**Language/Version**: TypeScript 6 (strict), React 19 SPA (Vite 8), Node 24 scripts

**Primary Dependencies**: MapLibre GL JS 6.20, three.js 0.187, valibot, zustand (all existing). No new
dependency.

**Storage**: route.json (static, versioned data); no runtime storage

**Testing**: Vitest (unit, data), Playwright (one e2e spec against the docker compose stack)

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; served from a Raspberry Pi 5

**Project Type**: pnpm/Turborepo monorepo: `packages/santa-core`, `packages/route-data`, `apps/web`

**Performance Goals**: 60 fps laptop / 30 fps mid-range phone (Constitution VI); refreshment state
O(log n) per frame (binary search over ≤ 13 refreshments, memoised times)

**Constraints**: pure, clock-injected core (Constitution I); 2D/3D parity (II); no asset files or
paid services; route.json grows by ~3 KB

**Scale/Scope**: 10–12 refreshments, 340 stops, two gift-bringers

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|-----------|--------|-----|
| I. Deterministic, time-driven | PASS | Refreshments are versioned, schema-validated route data; state is a pure function of (route, year, instant); arrivals untouched (SC-001). |
| II. One journey, two views | PASS | Both views read `JourneyState.refreshment`; stands, helper and drink badge exist in 2D and 3D. The automatic zoom is globe-only by the user's interview choice (2D following already ends on any camera input); recorded in spec. |
| III. Test-first critical paths | PASS | TDD for schema, timing, state, generator, poses, zoom, sound cues, panels; no timing-based e2e. |
| IV. Reuse, secure deps | PASS | No new dependency; GeoNames cache and land spans reused. |
| V. Pi, containers | PASS | Static data only; no server change. |
| VI. Simplicity, browsers, fps | PASS | Optional field instead of schema v3; models drawn by the existing layer; low quality drops animation details. |

Post-design re-check: PASS (no violations; Complexity Tracking empty).

## Project Structure

### Documentation (this feature)

```text
specs/016-eggnog-refreshments/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/refreshments.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── route/schema.ts              # + RefreshmentSchema, optional `refreshments`
├── route/parse.ts               # + cross-field rules
├── refreshment/
│   ├── phases.ts                # phase tables, phaseAt()
│   ├── times.ts                 # refreshmentTimes(), legPitStop lookup, standPoints()
│   └── state.ts                 # refreshmentState()
├── journey/state.ts             # pit-stop timing, land seconds, `refreshment` field
└── index.ts                     # exports

packages/route-data/
├── scripts/refreshmentPlan.ts   # pure selection (tested)
├── scripts/refreshments.ts      # CLI: reads route + GeoNames cache, writes route.json
├── data/route.json              # + refreshments, routeVersion 2026.3
└── src/refreshments.test.ts     # data checks (SC-001, SC-002)

apps/web/src/
├── bringer/bringer.ts           # + drink / helper texts
├── map/model/standModel.ts      # hut + elf/angel + sign + steam
├── map/model/helperModel.ts     # biplane + pilot + rope + basket; angels + basket; mug
├── map/model/refreshmentPose.ts # helperPose(), pitStopLift(), drinking flags
├── map/model/sleighLayer.ts     # draws stands, helper, mug; frame info
├── map/refreshmentIcons.ts      # canvas mug / plane / angels / badge icons
├── map/refreshmentLayers.ts     # 2D sources, layers, feature builders
├── map/refreshmentZoom.ts       # auto-zoom controller (pure stepping)
├── map/follow.ts                # uses refreshmentZoom on the globe
├── map/MapView.tsx              # wiring, stand clicks
├── audio/refreshmentSounds.ts   # cue planner + synthesiser
├── audio/bellPlayer.ts          # expose AudioContext for effects
├── audio/useSleighBells.ts      # drive refreshment sounds
├── panels/InfoPanel.tsx         # refreshing / next / mugs
├── panels/Summary.tsx           # total mugs
├── panels/StandDetails.tsx      # stand card
└── app/store.ts                 # selectedStandIndex
apps/web/e2e/refreshments.spec.ts
```

**Structure Decision**: extend the existing three workspaces; refreshment logic lives in a new
`refreshment/` folder of `@santa/core` beside `journey/`, view code next to the matching existing
modules.

## Complexity Tracking

No violations.
