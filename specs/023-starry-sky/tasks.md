---
description: "Task list for feature 023: starry sky around the globe"
---

# Tasks: Starry Sky Around the Globe

**Input**: Design documents from `specs/023-starry-sky/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/sky-debug.md, quickstart.md

**Tests**: TDD is mandatory for critical paths (Constitution III): sidereal time, catalogue
parsing/validation, star look, sky math and the quality plan. WebGL glue is covered by e2e.

**Per-task loop (Constitution)**: failing test → implement → lint, typecheck, tests → independent
reviewer sub-agent on the diff (≤ 3 rounds).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Add the generator `apps/web/scripts/make-sky.ts` (Node, `zlib` only): read a `bsc5.dat.gz` path argument, parse the BSC5 fixed-width fields (RA bytes 76–83, Dec 84–90, Vmag 103–107, B−V 110–114; skip entries without a J2000 position), keep V ≤ 6.0, write `apps/web/src/map/sky/stars.json` as `{ "version": 1, "source": "BSC5", "stars": [ra, dec, vmag, bv, ...] }` in hundredths ("ra 0…35,999", "dec −9,000…9,000", "vmag −200…600", "bv −50…400, missing B−V written as 60"), sorted brightest first; export the line parser for tests with a test in `apps/web/scripts/make-sky.test.ts` (Sirius HR 2491 line → ra 10129, dec −1672, vmag −146, bv 0)
- [X] T002 Run the generator on the downloaded catalogue to produce `apps/web/src/map/sky/stars.json` (≈5,080 stars) and add it to `.prettierignore`
- [X] T003 [P] Add `apps/web/src/map/sky/milky-way.webp` (2048×1024, conversion command in research R2) and `apps/web/src/map/sky/README.md` with sources, licences, credits and regeneration commands

## Phase 2: Foundational

- [X] T004 [P] TDD `siderealAngleDeg(utcMs)` (IAU 1982 GMST, degrees in [0, 360)) in `packages/santa-core/src/sky/sidereal.ts` with tests in `packages/santa-core/src/sky/sidereal.test.ts` (2000-01-01T12:00Z → 280.4606° ± 0.001; +6 h UTC → +90.246° ± 0.01; one sidereal day returns to the same angle); export from `packages/santa-core/src/index.ts`
- [X] T005 [P] TDD `parseCatalogue(json)` in `apps/web/src/map/sky/catalogue.ts` (tests `catalogue.test.ts`): reject `version` ≠ 1, a length not a multiple of 4, fewer than 4,000 or more than 6,000 stars, or out-of-range values; return `count`, celestial `direction` Float32Array (x = sin α cos δ, y = sin δ, z = cos α cos δ), `vmag` and `bv` arrays; a lookup of the 14 named stars of the contract by nearest position
- [X] T006 [P] TDD `skyMath.ts` in `apps/web/src/map/sky/` (tests `skyMath.test.ts`): `skyRotation(siderealDeg)` (3×3, celestial → globe frame, λ = α − θ), `invert4`, `cameraFromMatrix(M)` (dehomogenised M⁻¹·(0,0,1,0)), `projectDirection(M, d, width, height)` → CSS px or null if behind, `visibility(camera, d)` (0 behind Earth, 1 in open space, fade over closest approach 1.0 → 1.004); tested with a synthetic perspective × look-at matrix and Polaris near the axis (covers US2 scenario 1)

**Checkpoint**: shared math and data ready.

## Phase 3: User Story 1 - See a real starry sky around Earth (P1) 🎯 MVP

**Goal**: real stars in the space around the globe, none over Earth; 2D unchanged.

**Independent Test**: e2e at a fixed preview instant, zoomed out on the globe: pixels at located bright stars are brighter than the sky, the globe centre unchanged, 2D draws nothing.

- [X] T007 [P] [US1] TDD `starLook.ts` in `apps/web/src/map/sky/` (tests `starLook.test.ts`): `starSize(v)` = 1.3 + 2.2·t^1.5 and `starAlpha(v)` = 0.3 + 0.7·t^1.2 with t = clamp((6 − V)/7.5, 0, 1): monotonic, bounded (size ≤ 3.5 CSS px, alpha in [0.3, 1])
- [X] T008 [US1] Implement the custom layer `apps/web/src/map/sky/skyLayer.ts` (id `sky`, `renderingMode: '2d'`, plain WebGL2, no three.js): lazy `import('./stars.json')` on the first globe frame, star buffers, POINTS program (clip = M·(R·d, 0), z = 0, size × pixel ratio, soft disc, premultiplied blend, visibility × projectionTransition), returns at once when `shaderData.define` lacks `GLOBE`; `bindVertexArray(null)` before uploads (feature 015 gotcha); state for the debug hook
- [X] T009 [US1] Wire it in `apps/web/src/map/MapView.tsx`: add the layer before the first style layer on every style load (`getNowUtc` from the displayed instant), keep it first after re-attach, expose `window.__SANTA_SKY__` per `contracts/sky-debug.md` (including on-demand `countVisible()`) (declare the type next to `__SANTA_DAYNIGHT__`)
- [X] T010 [US1] E2E `apps/web/e2e/starry-sky.spec.ts`: globe zoomed out at a fixed preview instant (1280×800): `drawn` true, ≥ 4,000 stars loaded and `countVisible()` ≥ 150 (SC-001); `data-layer-order` starts with `sky` (FR-014); pixels at Sirius/Rigel/Betelgeuse/Vega (whichever are visible) clearly brighter than the sky colour; a star the hook reports behind Earth (visibility 0) leaves its pixel the globe's colour, not star-bright; switch to 2D → `drawn` false and no sky over the map

**Checkpoint**: MVP: a real starry sky in 3D.

## Phase 4: User Story 2 - The sky matches the moment and the camera (P1)

**Goal**: the sky follows the camera every frame and turns with sidereal time.

**Independent Test**: e2e: locate Polaris with a pole-centred camera (near the globe's top/behind
centre); move the preview time 6 h and the reported sidereal angle changes by ≈ 90.25°; a star's
pixel follows a camera rotation.

- [X] T011 [US2] Feed `siderealAngleDeg(displayed instant)` and the frame's matrix into the layer per frame in `apps/web/src/map/sky/skyLayer.ts`, and make `locate()` use exactly the frame's matrix, rotation and camera
- [X] T012 [US2] E2E in `apps/web/e2e/starry-sky.spec.ts`: two preview instants 6 h apart → `siderealDeg` differs by 90.25° ± 0.5; after a camera rotation (`map.rotateTo` via keyboard or the test hook) the located star pixel is bright at its new position; a star located behind Earth reports visibility 0

## Phase 5: User Story 3 - Star colours, twinkle and the Milky Way (P2)

**Goal**: true colours, gentle twinkle, a faint Milky Way photo aligned with the stars.

**Independent Test**: unit tests for colours and twinkle; e2e high quality: Milky Way texture
loaded, Betelgeuse redder than Rigel in pixels.

- [X] T013 [P] [US3] TDD colour and twinkle in `apps/web/src/map/sky/starLook.ts`: `starColor(bv)` (Ballesteros temperature → blackbody sRGB, mixed 40 % to white; B−V −0.03 bluer than 0.65, 1.85 redder), `twinkle(index)` → `{ period 2–6 s, phase }` for ~20 % of stars (fixed hash of the catalogue index, deterministic) else period 0, `twinkleFactor(t, period, phase)` in [0.75, 1]
- [X] T014 [US3] Add colours and twinkle to the star program (attribute colour, period, phase; uniform time from `performance.now()` and a twinkle on/off flag) in `apps/web/src/map/sky/skyLayer.ts`; never request extra repaints
- [X] T015 [US3] Add the Milky Way to `apps/web/src/map/sky/skyLayer.ts`: full-screen triangle, per-pixel view direction from M⁻¹ and the camera, inverse sky rotation to (α, δ), `u = 0.5 − α/360°`, `v = 0.5 − δ/180°`, dimmed (subtle), visibility per pixel, drawn before the stars; texture via `?url` import, `fetch` + `createImageBitmap`, mipmaps, REPEAT s / CLAMP t, generation counter, failures ignored (FR-012)
- [X] T016 [US3] E2E in `apps/web/e2e/starry-sky.spec.ts` (high quality, no reduced motion): `milkyWayReady` becomes true; Betelgeuse's pixel has a higher red/blue ratio than Rigel's; a failed Milky Way request (route abort) still draws stars

## Phase 6: User Story 4 - Gentle on slow devices and for reduced motion (P2)

**Goal**: low quality keeps stars, drops twinkle and Milky Way and never downloads the picture.

**Independent Test**: unit test of the plan; e2e with reduced motion: stars drawn, no
`milky-way` request, plan flags false.

- [X] T017 [P] [US4] TDD `skyPlan(quality)` in `apps/web/src/map/sky/skyPlan.ts` (tests `skyPlan.test.ts`): high → `{ stars: true, milkyWay: true, twinkle: true }`, low → `{ stars: true, milkyWay: false, twinkle: false }`
- [X] T018 [US4] `setPlan()` on the layer (load or release the Milky Way, twinkle flag, repaint) and call it from `apps/web/src/map/MapView.tsx` wherever quality reaches the day/night controller
- [X] T019 [US4] E2E in `apps/web/e2e/starry-sky.spec.ts`: reduced motion → `plan.milkyWay` false, no request matching `milky-way`, stars drawn; two screenshots of the same instant are identical in the sky area (SC-006)

## Phase 7: Polish & Cross-Cutting

- [X] T020 [P] Credits in `apps/web/src/panels/About.tsx` (FR-016): "Stars: Yale Bright Star Catalogue (Hoffleit & Warren, NASA ADC)" and "Milky Way: NASA/Goddard Space Flight Center Scientific Visualization Studio, Gaia DR2: ESA/Gaia/DPAC", with a test in `apps/web/src/panels/About.test.tsx` if one exists for credits
- [X] T021 Context restore and view switch: verify the layer comes back after `context-restore.spec.ts`'s flow and 2D→3D→2D (add a check to `apps/web/e2e/starry-sky.spec.ts`)
- [X] T022 Visual check with a scratch screenshot (deleted before commit): tune the Milky Way strength and star sizes for the "subtle, natural" look; record the final constants in `apps/web/src/map/sky/README.md`
- [X] T023 Performance: side-by-side perf against `main` (research R9), ≤ 5 % median increase following on the globe; record results in `specs/023-starry-sky/quickstart.md`
- [X] T024 Full gates: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit --audit-level=critical`, the Workers check (`pnpm cf:dev` + contract e2e with `E2E_BASE_URL=http://localhost:8787/`), `docker compose up -d --build` then the full e2e suite alone; check the download sizes (SC-005) from the build output

## Dependencies & Execution Order

- Setup (T001–T003) → Foundational (T004–T006) → US1 (T007–T010) → US2 (T011–T012) → US3 (T013–T016) and US4 (T017–T019) → Polish.
- US3 and US4 both edit `skyLayer.ts`: do them one after the other (US3 first).
- [P] tasks within a phase touch different files.

## Parallel Example

```text
T004 sidereal.ts   |  T005 catalogue.ts  |  T006 skyMath.ts      (Phase 2)
T007 starLook.ts   (while T008 layer skeleton is written)
T013 starLook colour/twinkle  |  T017 skyPlan.ts
```

## Implementation Strategy

MVP = US1 (stars placed correctly need US2's sidereal turn too, which costs one uniform, so T011
lands right after). Then the look (US3), then the quality rules (US4), then polish and gates.

## Phase 8: Convergence

- [X] T025 Add an e2e pixel check in `apps/web/e2e/starry-sky.spec.ts` that a red catalogue star (Betelgeuse, Antares or Aldebaran) is drawn with a higher red/blue ratio than a blue-white one (Rigel, Spica or Vega), at an instant and camera where both are in open space, per FR-007 / US3/AC1 (partial)
