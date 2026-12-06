# Implementation Plan: 3D Santa, Sleigh and Reindeer on the Globe

**Branch**: `003-santa-3d-sleigh` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-santa-3d-sleigh/spec.md`

## Summary

In the 3D globe view, replace the flat sleigh picture with an animated 3D team: Santa in his
sleigh, eight reindeer in four pairs and Rudolph in front with a glowing red nose. The model is
drawn by a MapLibre custom layer that renders CC0 glTF assets with three.js inside MapLibre's
WebGL context (research R1, R2). Placement, size, orientation, horizon test, team layout,
animation parameters and the presentation state machine are pure, unit-tested functions
(R4-R7); three.js, the layer module and the model files load lazily the first time the 3D view is
shown. The flat picture stays as the 2D marker and as the 3D fallback while loading or on failure.
Follow Santa tilts the globe camera to 50° (R8). The 2D view is unchanged.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 for tooling

**Primary Dependencies**: existing React 19, Vite 8, MapLibre GL JS 6.20, zustand; **new**:
`three@~0.187.0` (runtime, lazy chunk), `@types/three@~0.187.0` (dev)

**Storage**: N/A (static `.glb` assets bundled by Vite)

**Testing**: Vitest (pure modules, TDD), Playwright e2e on the composed stack (Chromium gates)

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; served by the app's
Nginx container on Raspberry Pi 5 (arm64)

**Project Type**: web application (pnpm/Turborepo monorepo: `apps/web`, `packages/*`)

**Performance Goals**: 60 fps laptop / ≥ 30 fps mid-range phone in 3D with the animated model
(SC-003); model download ≤ 1 MB (SC-004)

**Constraints**: no change to the simulation core or route data; north-up camera, no manual
tilt/rotate (001 FR-010); CSP unchanged; base path respected (002)

**Scale/Scope**: one model instance (sleigh + Santa + 9 reindeer) on one map

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Check | Status |
| --------- | ----- | ------ |
| I. Deterministic, time-driven simulation | Model reads `JourneyState` only; animation is display-only from the frame clock and never feeds back (FR-009). Core untouched. | Pass |
| II. One journey, two views | 2D explicitly out of scope at the user's request, recorded in spec "Decisions" (allowed by II). Placement uses the shared state; no position/heading logic in view code. 3D failure keeps today's fallbacks plus the flat picture. | Pass (recorded exception) |
| III. Test-first on critical paths | TDD for placement maths, size, horizon, layout, animation params, state machine, follow pitch, asset budget. three.js/MapLibre drawing not unit-tested (third-party). E2E on the deployed stack for both views. | Pass |
| IV. Maintained, secure dependencies | `three` MIT, release 2026-10-30, very active; `@types/three` dev only. `pnpm audit --audit-level=critical` must pass. Assets CC0, self-hosted, no API keys. | Pass |
| V. Raspberry Pi 5, container-first | Static assets only; Nginx gains one MIME type and gzip type. No new service. arm64 image build unchanged. | Pass |
| VI. Simplicity, modern browsers | One new runtime dependency, justified below; lazy chunk; low-quality mode freezes animation. | Pass (see Complexity Tracking) |

**Post-design re-check (after Phase 1)**: Pass. The design adds one pure module group
(`apps/web/src/map/model/`), one lazy layer module, and edits to `follow.ts`, `projection.ts`,
`MapView.tsx`, `About.tsx` and the Nginx template. No new package, service or container.

## Key Design Decisions

1. **Custom layer + three.js in MapLibre's context** (R1, R2). One blended model-to-clip matrix
   per frame reproduces MapLibre's own globe/mercator transition exactly.
2. **Runtime team assembly from CC0 parts** (R3). One reindeer asset cloned nine times; Rudolph's
   nose is a project-made glowing sphere.
3. **Pure maths, thin renderer**. `placement.ts`, `size.ts`, `layout.ts`, `animation.ts`,
   `presentation.ts` hold all decisions; `sleighLayer.ts` only wires them to three.js and
   MapLibre.
4. **Flat picture is the fallback** (R7). The `santa` symbol layer stays; it is hidden only in 3D
   while the model is `ready`.
5. **Follow tilt in the follow controller** (R8). `applyView` resets pitch; the follow update sets
   50° on the globe and 0 in mercator.
6. **Lazy loading**. `MapView` imports `./model/sleighLayer.ts` dynamically when the view first
   becomes 3D; the `.glb` URLs are `?url` imports inside that chunk.

## Project Structure

### Documentation (this feature)

```text
specs/003-santa-3d-sleigh/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── assets.md            # Phase 0: chosen CC0 assets, licence evidence, processing steps
├── contracts/
│   └── ui-and-assets.md # Phase 1: DOM/debug hooks, static assets, About credits
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
apps/web/
├── src/map/
│   ├── model/                    # NEW
│   │   ├── assets/               # NEW: *.glb (CC0) + CREDITS.md
│   │   ├── credits.ts            # asset credit list (About dialog, budget test)
│   │   ├── placement.ts          # local frames, model matrices, blend, horizon test
│   │   ├── size.ts               # on-screen size from zoom/viewport, px → model units
│   │   ├── layout.ts             # team layout (sleigh, Santa, 9 reindeer, nose offset)
│   │   ├── animation.ts          # animationFrame(quality, tMs)
│   │   ├── presentation.ts       # idle/loading/ready/failed state machine
│   │   ├── sleighLayer.ts        # lazy: three.js custom layer (not unit-tested)
│   │   └── *.test.ts
│   ├── follow.ts                 # + 3D follow pitch
│   ├── projection.ts             # + pitch reset on view change
│   ├── layers.ts                 # + santa layer visibility helper
│   └── MapView.tsx               # + lazy model layer wiring, data attributes
├── src/panels/About.tsx          # + 3D model credits
└── e2e/sleigh-model.spec.ts      # NEW
docker/nginx/
├── nginx.conf / default.conf.template   # + model/gltf-binary MIME and gzip type
```

**Structure Decision**: All code stays in `apps/web`; the feature is presentation only, so no
change to `packages/core` or `packages/route-data` (Constitution II: view code consumes the
shared state).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --------- | ---------- | ------------------------------------ |
| New runtime dependency `three` | glTF loading, skinned animation and materials for the model; MapLibre has no model rendering | Hand-written WebGL glTF renderer is far more custom code (Constitution IV); deck.gl is a larger second framework (research R1) |
