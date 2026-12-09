# Tasks: Day and Night on the Map – Time-Accurate Terminator and Sunlight

**Input**: Design documents from `/specs/015-day-night-terminator/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/daynight.md, quickstart.md

**Tests**: TDD is mandatory for critical maths (Constitution III); test tasks come first in each
group. WebGL / three.js wiring is third-party drawing and is covered by e2e only.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Create the three.js-free folder `apps/web/src/map/daynight/` and the folder `packages/santa-core/src/sun/` (no new dependencies; plan.md)
- [x] T002 [P] Add the city-lights texture `apps/web/public/textures/night-lights.jpg` (NASA Black Marble 2016 via GIBS, reduced to a warm-pixel grayscale mask, research R4) and record its source and licence (public domain, credit "NASA Black Marble") in `apps/web/public/textures/README.md`

---

## Phase 2: Foundational (blocking all stories)

- [x] T003 Generate the ephemeris reference fixtures offline with Astronomy Engine via `npx` in the session scratchpad (NOT a project dependency): subsolar lat/lng at 20 instants spread over 2000–2100 (including both 2026 solstices and equinoxes) and sunrise/sunset (sun centre at 0°, no refraction) for 10 cities on 2026-12-24; store them as a constant in `packages/santa-core/src/sun/sun.test.ts` with a comment naming the source
- [x] T004 Write failing tests in `packages/santa-core/src/sun/sun.test.ts`: `sunPosition(utcMs)` subsolar point within 0.1° of every fixture (SC-001), `|lat| ≤ 23.5`, `lng` in (−180, 180], `vector` is unit length and equals `[sin λ cos φ, sin φ, cos λ cos φ]`; `sunElevationDeg` is 90 at the subsolar point and −90 at the antipode; sunrise/sunset found by bisection on `sunElevationDeg = 0` within 1 minute of the fixtures; `daylight(e)` = 1 for e ≥ 0, 0 for e ≤ −18, smoothstep between (0.5 at −9, monotonic); `daylightAt` composes them
- [x] T005 Implement `sunPosition`, `sunElevationDeg`, `daylight`, `daylightAt` and `SunPosition` in `packages/santa-core/src/sun/sun.ts` (NOAA/Meeus low-precision, research R1, R2) and export them from `packages/santa-core/src/index.ts`
- [x] T006 [P] Write failing tests in `apps/web/src/map/daynight/tick.test.ts` for `daylightBucket(utcMs, quality)` = `floor(utcMs / 60 000)` in high and `floor(utcMs / 300 000)` in low (research R10)
- [x] T007 [P] Implement `daylightBucket` in `apps/web/src/map/daynight/tick.ts`
- [x] T008 [P] Write failing tests in `apps/web/src/services/config.test.ts` (or the existing config test file) for the optional `nightLightsUrl` and `nightLightsAttribution` fields: empty/missing → defaults (`${BASE_URL}textures/night-lights.jpg`, "Night lights: NASA Black Marble"), non-empty strings kept
- [x] T009 Implement the two config fields in `apps/web/src/services/config.ts`, plumb `NIGHT_LIGHTS_URL` / `NIGHT_LIGHTS_ATTRIBUTION` (default empty = bundled) through `docker/nginx/entrypoint.sh`, `docker/nginx/default.conf.template`, `docker/web/Dockerfile`, `compose.yaml` and the Vite dev plugin in `apps/web/vite.config.ts`, mirroring `IMAGERY_URL`

**Checkpoint**: the sun is known for any displayed instant.

---

## Phase 3: User Story 1 – See where it is day and where it is night (P1) 🎯 MVP

**Goal**: both views on both basemaps show the night side darkened (with city lights in high
quality), the day side lifted on the night map, a soft 0° → −18° gradient, continuous at the poles
and the antimeridian, moving smoothly with the displayed time.

**Independent Test**: fixed preview instant 2026-12-21 12:00 UTC → day/night pixels and
`data-subsolar` as in quickstart.md.

- [x] T010 [P] [US1] Write failing tests in `apps/web/src/map/daynight/shading.test.ts` for `shadingPlan(basemap, quality)` (data-model.md "ShadingPlan"): satellite `baseNightAlpha 0.65`, `topNightAlpha 0.4`, `dayLift 0`, full-night imagery `(1 − base)(1 − top)` within 0.15–0.25 (Clarification Q2); night map `baseNightAlpha 0.25`, `topNightAlpha ≤ 0.40`, `dayLift ≥ 0.15`; `topNightAlpha ≤ 0.45` always (labels keep ≥ 55%, FR-015); `cityLights` false in low quality and true in high
- [x] T011 [P] [US1] Implement `shadingPlan` in `apps/web/src/map/daynight/shading.ts`
- [x] T012 [US1] Implement the custom WebGL2 layer `createDayNightLayer({ id, role, getNowUtc, getPlan, nightLightsUrl })` in `apps/web/src/map/daynight/dayNightLayer.ts` (research R3, R4): world mesh from MapLibre `createTileMesh({ granularity: 128, extendToNorthPole: true, extendToSouthPole: true }, '16bit')`; program compiled per `shaderData.variantName` with the prelude and define; per-frame uniforms from `getProjectionData({ tileID: { wrap, canonical: {x:0,y:0,z:0} }, applyGlobeMatrix: true })` and the sun vector from `sunPosition(getNowUtc())`; vertex → unit-sphere normal (MapLibre pole vertices → (0, ±1, 0)); fragment: per-pixel elevation, `daylight` smoothstep identical to `@santa/core`, premultiplied output `blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`, night tint, day lift, city lights (role `base` only, sampled equirectangularly, warm `(1.0, 0.78, 0.45)`, softened above zoom 6); depth test off; one draw per visible world wrap in mercator (capped ±3), wrap 0 in globe; texture loaded only while the plan says `cityLights` (released otherwise; a load failure leaves it black, no notice); GPU resources freed in `onRemove`; no draw while `getNowUtc()` is null
- [x] T013 [US1] Add the layers in `apps/web/src/map/MapView.tsx`: `daynight-base` before `country-border`, `daynight-top` before the first journey layer (after `city-label`), re-added on style rebuild / context restore like the sleigh layer, fed with the displayed instant (`lastNowRef`), the current basemap and quality (`setPlan` on change), and the config `nightLightsUrl`; trigger a repaint when the plan changes
- [x] T014 [US1] Expose `data-subsolar="<lat>,<lng>"` (1 decimal) on the map container, updated on each daylight tick (`daylightBucket` change, or view/basemap/bringer/style change) in `apps/web/src/map/MapView.tsx` (contracts/daynight.md)
- [x] T015 [US1] Add the city-lights attribution (config `nightLightsAttribution`) to the map's attribution control (always: the shading is always on, and MapLibre's custom attribution cannot follow quality) in `apps/web/src/map/useMaplibre.ts` or `MapView.tsx` (FR-019)
- [x] T016 [US1] Write the e2e spec `apps/web/e2e/daynight.spec.ts`: preview at 2026-12-21 12:00 UTC; in 2D and 3D, on satellite and on the night map, sample canvas pixels at a day point and a night point (helpers from `e2e/mercator.ts`): night darker on satellite, day lighter on the night map by ≥ 15% luminance (Clarification Q2); a night pixel next to the North Pole in 3D and night pixels either side of ±180° in 2D are darkened (FR-009); `daynight-top` sits above `city-label` and below `travelled-glow` in the style layer order (FR-010); `data-subsolar` ≈ `-23.4,0.x`; both layers exist; with low quality forced, no request for `textures/night-lights.jpg` (SC-007)

**Checkpoint**: MVP – day and night on the map.

---

## Phase 4: User Story 2 – The gift giver is lit by the sun where it flies (P1)

**Goal**: 3D models lit from the true sun direction at their position (bright by day, warm in
twilight, dim moonlit at night); 2D gift-giver marker dims at night.

**Independent Test**: unit tests on `modelLighting`; e2e screenshot of the 3D team by day and by night.

- [x] T017 [P] [US2] Write failing tests in `apps/web/src/map/daynight/modelLighting.test.ts` for `modelLighting(sun, lat, lng, headingDeg, kind)` (data-model.md "ModelLighting"): `keyDir` is unit length and equals the sun direction in model axes (+X left, +Y up, +Z forward; sun due north at heading 0 → +Z, at heading 90 → +X/left; overhead sun → +Y); key intensity 1.6 when elevation ≥ 6°, 0 when ≤ −4°, smooth between; key colour warm below 15°, white above; sky intensity 2.2 by day and 0.9 at night for `team`, 1.3 floor at night for `home`; total night light ≤ 60% of day (SC-005)
- [x] T018 [P] [US2] Implement `modelLighting` in `apps/web/src/map/daynight/modelLighting.ts` (research R8, uses `surfaceFrame` maths from `apps/web/src/map/model/placement.ts`)
- [x] T019 [US2] Move the lights out of each built figure into one sky + key pair per scene in `sleighLayer.ts` (the figure roots turn with yaw and bank, so lights inside them would turn too; done instead of exposing them): team in `apps/web/src/map/model/sleighLayer.ts` (`buildTeam`), `apps/web/src/map/model/jezisekModel.ts`, `apps/web/src/map/model/homeModel.ts`, `apps/web/src/map/model/stableModel.ts` (return them as `lights: { sky, key }`; part-name tests unchanged)
- [x] T020 [US2] Apply `modelLighting` every frame in `apps/web/src/map/model/sleighLayer.ts`: team/figure at the team position and heading (`kind: 'team'`), home at the home point and departure heading (`kind: 'home'`); sun from the displayed instant (`options.getNowUtc()`); set `key.position` = `keyDir`, intensities and colours; emissive parts untouched (FR-012)
- [x] T021 [P] [US2] Write failing tests in `apps/web/src/map/layers.test.ts` that `santaFeature(state, projection, sun)` and `homeFeature(route, bringer, projection, sun)` carry `daylight` = `daylightAt(sun, lat, lon)` of the true (unclamped) position, and 1 when no sun is given
- [x] T022 [US2] Implement the `daylight` property in `santaFeature` / `homeFeature` in `apps/web/src/map/layers.ts`, pass the sun from the updater (`apps/web/src/map/updateMap.ts`) and set `icon-opacity` `0.75 + 0.25 · daylight` on the `santa` and `home` layers (FR-014)

**Checkpoint**: gift giver lit by the sun in 3D, dimmed at night in 2D.

---

## Phase 5: User Story 3 – The rest of the map belongs to the same day and night (P2)

**Goal**: labels/borders dim (via the top layer, US1), delivered gifts dim, the lights glow
stronger at night, the atmosphere halo follows the sun.

**Independent Test**: unit tests on `glowGradient`, `lightPositionForSun`, gift daylight; e2e halo/label checks.

- [x] T023 [P] [US3] Write failing tests in `apps/web/src/map/daynight/glow.test.ts` for `glowGradient(path, sun)`: a MapLibre `interpolate` on `line-progress` with ≤ 24 stops at cumulative-length fractions 0…1 (strictly increasing), alpha 0.35 where daylight is 1 and 0.70 where it is 0, a constant gradient for a single-point or empty path; validate with `@maplibre/maplibre-gl-style-spec` `expression` parsing
- [x] T024 [P] [US3] Implement `glowGradient` in `apps/web/src/map/daynight/glow.ts`
- [x] T025 [US3] In `apps/web/src/map/layers.ts` add a `travelled-glow` source with `lineMetrics: true` (on the bulbs' own source line metrics stretch their `line-pattern` into streaks, found in the visual check) and drive `travelled-glow` with `line-gradient` (replacing `line-color`/`line-opacity` 0.35); in `apps/web/src/map/MapView.tsx` / `updateMap.ts` rebuild it on each daylight tick and when the path grows (throttled to the tick or a new path step) (FR-016)
- [x] T026 [P] [US3] Write failing tests in `apps/web/src/map/daynight/atmosphere.test.ts`: re-implement MapLibre's `getSunPos` (`sphericalToCartesian` with azimuth + 90°, negate, map-anchor rotations roll/pitch/bearing/centre lat/lng) for several cameras and check that `lightPositionForSun(sun)` makes it equal (within 1e-6) the globe-frame sun vector expressed in that camera frame, i.e. the halo's sun is fixed to the subsolar point (research R9)
- [x] T027 [P] [US3] Implement `lightPositionForSun` in `apps/web/src/map/daynight/atmosphere.ts`
- [x] T028 [US3] Call `map.setLight({ anchor: 'map', position: lightPositionForSun(sun) })` on each daylight tick and on view/style change in `apps/web/src/map/MapView.tsx` (FR-017)
- [x] T029 [P] [US3] Write failing tests in `apps/web/src/map/layers.test.ts` for `giftDaylightStates(route, visitedCount, sun)` (a pure helper returning `[stopIndex, daylight]` for visited stops) and for `giftPopsCollection` carrying `daylight`
- [x] T030 [US3] Implement `giftDaylightStates` and the pops `daylight` property in `apps/web/src/map/layers.ts`; set the `daylight` feature-state on the `stops` source on each daylight tick in `apps/web/src/map/updateMap.ts` (or `MapView.tsx`); multiply the `visited-gifts` and `gift-pops` `icon-opacity` by `0.55 + 0.45 · daylight` (feature-state default 1) (FR-015)
- [x] T031 [US3] Dim the 3D delivered gifts in `apps/web/src/map/model/sleighLayer.ts`: multiply each instance colour by `0.55 + 0.45 · daylight` of its stop (daylight cached per tick from the stops, not recomputed per frame)

**Checkpoint**: the whole scene shares the same day and night.

---

## Phase 6: User Story 4 – Santa's home in polar night stays cosy (P3)

**Goal**: polar-night home readable; Bethlehem stable follows the real local sun.

**Independent Test**: e2e screenshot of the home during the countdown; unit test of the `home` floor (T017).

- [x] T032 [US4] Verify in `apps/web/src/map/model/sleighLayer.ts` that the home uses `kind: 'home'` and tune the floor in `apps/web/src/map/daynight/modelLighting.ts` so the parked team, house, elves and lit windows read clearly in a 3D screenshot during the countdown (scratch screenshot spec deleted before commit)
- [x] T033 [US4] Add e2e checks to `apps/web/e2e/daynight.spec.ts`: during the countdown the home is drawn (`home` frame info) and the canvas around the home point is not black (mean luminance above a threshold); Ježíšek mode at a Bethlehem daytime instant shows the stable lit

---

## Phase 7: Polish & Cross-Cutting

- [x] T034 [P] Update `README.md` (feature list, NIGHT_LIGHTS_* configuration, NASA Black Marble attribution)
- [x] T035 Run `pnpm verify`, `pnpm format:check`, `docker compose up -d --build`, then the full `pnpm e2e` alone (memory gotcha: no concurrent Playwright runs); fix regressions in existing specs (e.g. pixel-based basemap/sleigh checks affected by the shading)
- [x] T036 Visual review: screenshots of 2D/3D on both basemaps at day, twilight and night for Santa and Ježíšek; tune `shadingPlan` / `modelLighting` constants within the spec bounds; check the frame rate stays smooth (FR-020): in an e2e run with day/night on, the map's `data-quality` stays `high` after the quality monitor's warm-up and judging windows (SC-006)
- [x] T037 Run quickstart.md validation end to end

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 (T003–T005 block every story; T006–T009 block US1's MapView wiring).
- US1 (T010–T016) is the MVP and provides the layer sandwich that US3's label dimming relies on.
- US2 (T017–T022) depends only on Phase 2; can run alongside US1 (different files except
  `layers.ts`, which T022 touches after T013's MapView changes).
- US3 depends on US1 (top layer) and the daylight tick wiring (T014).
- US4 depends on US2 (T017–T020).
- Polish last.

## Parallel Examples

- Phase 2: T006/T007 and T008 in parallel with T003–T005.
- US1: T010/T011 in parallel with T012.
- US2: T017/T018 in parallel with T021.
- US3: T023/T024, T026/T027 and T029 in parallel.

## Implementation Strategy

MVP = Phases 1–3 (day/night on the map). Then US2 (model lighting, also P1), US3 polish layers,
US4 home readability, then Polish. Each task: failing test → implementation → lint/typecheck/test
→ independent review (Constitution workflow).

## Phase 8: Convergence

- [x] T038 (Done as a measurement, recorded in research.md R12: the e2e check depended on machine load and broke Constitution III's no-timing rule under parallel runs, so it was removed.) Add an e2e check to `apps/web/e2e/daynight.spec.ts` that, on the 3D globe with day and night drawn (high quality, satellite), the map's `data-quality` stays `high` after the quality monitor's warm-up and judging windows per FR-020, SC-006 (partial)
