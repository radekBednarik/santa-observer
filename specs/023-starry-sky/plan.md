# Implementation Plan: Starry Sky Around the Globe

**Branch**: `023-starry-sky` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/023-starry-sky/spec.md`

## Summary

The 3D globe gets a real night sky: the ~5,000 naked-eye stars of the Yale Bright Star Catalogue
(magnitude ≤ 6.0) at their J2000 positions, coloured from their B−V index, plus a faint Milky Way
from NASA SVS "Deep Star Maps 2020" (the background map with the bright stars removed, in celestial
coordinates). Both are drawn by one MapLibre **custom layer** (plain WebGL2, like the day/night
layer) placed at the bottom of the style, so everything else draws over it and MapLibre's
atmosphere halo blends over it.

Stars are directions, not places: each is projected with MapLibre's globe matrix and `w = 0`
(a point at infinity), turned about Earth's axis by the Greenwich mean sidereal angle of the
displayed instant (a pure function in `@santa/core`). Earth hides them by an analytic ray–sphere
test against the camera position recovered from the same matrix, so the result never depends on
MapLibre's internal pass order. The Milky Way is a full-screen triangle whose fragment shader turns
each pixel back into a sky direction and samples the equirectangular texture. In low quality the
Milky Way and twinkle are off (and the picture is never fetched); reduced motion is low quality in
this app, so it gets the same.

## Technical Context

**Language/Version**: TypeScript 5 (strict), GLSL ES 3.00 (WebGL2)

**Primary Dependencies**: maplibre-gl ~6.20 (custom layer API, `defaultProjectionData`), React 19,
zustand; no new dependency

**Storage**: static files: `stars.json` (generated, committed), `milky-way.webp` (generated,
committed, hashed by Vite)

**Testing**: Vitest (math, data, layer plan), Playwright e2e (pixels at projected star positions,
Earth occlusion, low quality, 2D unchanged)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop and mobile); Raspberry Pi 5 Compose
stack and Cloudflare Workers serve the same build

**Project Type**: web application (pnpm/Turborepo monorepo: `apps/web`, `packages/santa-core`)

**Performance Goals**: ≤ 5 % extra processor cost per second following on the globe (side-by-side
perf, research R9); 60 fps laptop, 30 fps mid-range phone

**Constraints**: ≤ 150 KB compressed extra download in low quality, ≤ 1 MB in high quality; no
run-time third-party request; positions within 0.5°

**Scale/Scope**: ~5,000 points and one full-screen triangle per frame; one 2048×1024 texture

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Deterministic, time-driven | PASS | Sky orientation is a pure function of the displayed UTC instant (`siderealAngleDeg` in `@santa/core`, tested). Twinkle phases come from a fixed per-star hash; twinkle progress uses frame time, which is presentation only and off in tests (reduced motion). |
| II. 2D/3D parity | PASS (recorded exception) | Spec Clarifications record why 2D is out of scope: the flat map has no space around it. The layer is added in both views and draws nothing on the flat map. |
| III. Test-first on critical paths | PASS | TDD for sidereal angle, star direction and screen projection, camera position, occlusion, magnitude/colour mapping, twinkle, catalogue parsing and data validation, quality plan. Shader/WebGL glue is third-party drawing: covered by e2e pixel checks, not unit tests. |
| IV. Reuse, secure dependencies | PASS | No new package. Data: Yale BSC5 (public NASA ADC data) and NASA SVS (free with credit; Gaia DR2 ESA/Gaia/DPAC). Licences in research R1, R2 and the About credits. |
| V. Pi first, Workers second | PASS | Only static files; the WebP is a hashed `/assets/*.webp` (already asset-first in `wrangler.jsonc`), stars ship in a hashed JS chunk. No new endpoint or header. |
| VI. Simplicity, modern browsers | PASS | One custom layer module, one controller hook-in, WebGL2 only (already required by MapLibre 6). No new service. |

Post-design re-check (after Phase 1): PASS, no change. Complexity Tracking: none.

## Project Structure

### Documentation (this feature)

```text
specs/023-starry-sky/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── sky-debug.md      # window.__SANTA_SKY__ test hook and data attributes
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/
├── sky/sidereal.ts            # siderealAngleDeg(utcMs): GMST, pure (new)
├── sky/sidereal.test.ts
└── index.ts                   # export it

apps/web/
├── scripts/make-sky.ts        # generator: bsc5.dat(.gz) -> stars.json; EXR -> WebP documented
├── src/map/sky/
│   ├── stars.json             # generated catalogue (prettierignore)
│   ├── milky-way.webp         # generated texture (hashed by Vite)
│   ├── README.md              # sources, licences, how to regenerate
│   ├── catalogue.ts           # parse + validate stars.json -> typed arrays (tested)
│   ├── starLook.ts            # magnitude -> size/alpha, B−V -> RGB, twinkle (tested)
│   ├── skyMath.ts             # sky rotation, camera position, projection, occlusion (tested)
│   ├── skyPlan.ts             # quality -> {milkyWay, twinkle} (tested)
│   ├── skyLayer.ts            # MapLibre custom layer (WebGL2 glue, e2e-covered)
│   └── *.test.ts
├── src/map/MapView.tsx        # add the layer at the bottom; plan follows quality; debug hook
├── src/panels/About.tsx       # credits (FR-016)
└── e2e/starry-sky.spec.ts     # pixels at projected stars, occlusion, low quality, 2D
```

**Structure Decision**: the shared time math (sidereal angle) goes in `@santa/core` beside
`sunPosition` (Constitution I). Everything visual lives in a new `apps/web/src/map/sky/` folder,
mirroring `map/daynight/`. The sky module must not import three.js (it is loaded by the shared
map code, see the feature 012 gotcha).

## Complexity Tracking

None.
