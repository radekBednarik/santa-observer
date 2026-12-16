# Implementation Plan: Automatic Landmark Tiles

**Branch**: `022-auto-landmark-tiles` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/022-auto-landmark-tiles/spec.md`

## Summary

While the visitor follows the gift-bringer on the 3D globe, the tiles of landmarks in view open by
themselves, 10 seconds each. A pure state machine decides what to show (research R1) from the
landmarks in view, classified by projecting their points (R2). It opens tiles through a store action
that never touches what the visitor opened (R4). Every open landmark tile highlights its landmark
with a larger icon and a pulsing ring, drawn by the map (R3). A round button turns the feature off; phones do
not have it (R6, R7).

## Technical Context

**Language/Version**: TypeScript 6 (strict)

**Primary Dependencies**: React 19, zustand 5, MapLibre GL JS 6.20; no new dependency

**Storage**: one more field in the saved view preferences (localStorage)

**Testing**: Vitest (tour, view classification, preferences, store, card, button, highlight), Playwright
e2e (`auto-landmarks.spec.ts`) with the injected clock

**Target Platform**: latest two Chrome, Firefox, Safari; Pi and Cloudflare Workers unchanged

**Project Type**: web application (pnpm monorepo: `apps/web`, `packages/santa-core`)

**Performance Goals**: processor time grows by at most 5 % (SC-006); no extra map repaints in 2D

**Constraints**: no focus change, no camera change, no server change; CSP unchanged

**Scale/Scope**: 61 landmarks, two decisions a second, about 10 new and 10 changed source files

## Constitution Check

| Principle                   | Check                                                                                                                              | Status |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Deterministic simulation | No simulation change; the tour takes its time as input                                                                             | Pass   |
| II. 2D/3D parity            | Automatic tiles are 3D only: asked for by the user, recorded in the spec with the reason. The highlight is delivered in both views | Pass   |
| III. Test-first             | TDD for the tour, view classification, preferences, store rules, card and highlight; e2e with the fake clock, no real-time waits   | Pass   |
| IV. Reuse, secure deps      | No new dependency; MapLibre layers                                                                                                 | Pass   |
| V. Pi first, Workers second | Browser only                                                                                                                       | Pass   |
| VI. Simplicity, browsers    | One interval, one pure module, existing tile reused                                                                                | Pass   |

Post-design re-check: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/022-auto-landmark-tiles/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/ui.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/prefs/prefs.ts        # + autoLandmarks
apps/web/src/
├── landmarks/
│   ├── landmarkTour.ts          # pure state machine (R1)
│   ├── landmarkView.ts          # fit of each landmark: projection, horizon, obstacles (R2)
│   ├── landmarkHighlight.ts     # highlight layer + ring (R3)
│   ├── useLandmarkTour.ts       # 500 ms loop: view + store -> tour -> store
│   ├── phoneLayout.ts           # phone query and hook (R6)
│   ├── AutoLandmarksButton.tsx
│   └── *.test.ts(x)
├── app/store.ts, app/Main.tsx, app/ticker.ts
├── map/MapView.tsx, map/layers.ts (click lookup over both landmark layers), map/placeLayers.ts
├── panels/LandmarkCard.tsx
├── guide/guideContent.ts, guide/useGuideSituation.ts
└── styles/app.css
apps/web/e2e/auto-landmarks.spec.ts, e2e/fixtures.ts
README.md
```

**Structure Decision**: the feature's own logic sits in one folder, `apps/web/src/landmarks`; existing
modules only get their connection points.

## Complexity Tracking

No violations.
