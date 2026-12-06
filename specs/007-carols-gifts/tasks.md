# Tasks: Carols, a World-Sized Gift Count and Falling Gifts

**Input**: Design documents from `specs/007-carols-gifts/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/core-and-ui.md,
quickstart.md

**Tests**: Required by the constitution (Principle III) for the simulation (gift scaling, span
maths, counter, schema v2), preferences, the volume and play policy, and the particle maths.
Three.js and Web Audio wiring are glue; the player gets tests with fakes because it carries
playlist and failure logic. E2E covers the visible flows.

**Per-task loop (constitution)**: failing test first where listed, then lint/typecheck/tests,
then an independent reviewer sub-agent on the task diff (max 3 rounds).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Add `@turf/boolean-point-in-polygon` (`^7.5.1`, same turf family as core) as a
      devDependency of `packages/route-data/package.json` and an `"enrich": "node scripts/enrich.ts"`
      script; `pnpm install`; confirm `pnpm audit --audit-level=critical` passes

## Phase 2: Foundational (blocking prerequisites)

- [x] T002 Write failing tests, then add pure helpers in new
      `packages/santa-core/src/journey/gifts.ts` (+ `gifts.test.ts`), exported from `index.ts`:
      `STOP_SHARE = 0.5`; `scaleStopGifts(weights, total)` with largest-remainder rounding (sum
      exactly `total`, proportional, zero weights stay 0, ties by lower index, all-zero weights
      split evenly); `spanOverlap(spans, upTo)` (land fraction of `[0, upTo]`, `upTo` clamped to
      0..1); `insideSpan(spans, at)` (half-open `[start, end)`)
- [x] T003 Write failing tests, then move the route schema to v2 in
      `packages/santa-core/src/route/schema.ts` and `parse.ts` (+ `parse.test.ts`) per
      data-model.md: `schemaVersion: 2`; `worldPopulation: { count: int ≥ 1, source: non-empty }`;
      `landSpans`: "length = `stops.length + 1`", each pair "`0 ≤ start < end ≤ 1`, sorted, not
      overlapping"; cross-field "`Σ gifts ≤ count`" and "if `count − Σ gifts > 0` there must be at
      least one span". Update `src/test-utils/route-fixture.ts` to produce valid v2 routes (an
      option for spans and population), and fix every core test that builds routes
- [x] T004 Write `packages/route-data/scripts/enrich.ts` per research R1-R3: read `data/route.json`,
      download and cache Natural Earth `ne_10m_land.geojson` in `.cache/` (generic User-Agent),
      bbox-prefiltered point-in-polygon over samples of the real flown path (`legGeometries` and
      `sampleLeg` from `@santa/core`) every `min(1 km, leg/2000)`, merge runs into spans (drop runs
      of fewer than 2 samples), round to 6 decimals, rescale gifts with `scaleStopGifts(gifts,
      round(W × STOP_SHARE))`, set `worldPopulation` (8 300 000 000, "UN World Population
      Prospects 2024, medium variant, mid-2026 (rounded)"), `schemaVersion: 2`,
      `routeVersion: "2026.2"`, extend the attribution (Natural Earth public domain, UN WPP), and
      validate with `parseRoute` before writing. Make it idempotent: re-running scales from the
      stored weights and gives the same output. Call the same function at the end of
      `scripts/generate.ts`: generate builds the unvalidated base object (no `parseRoute` on a v1
      shape) and `enrich()` validates the final v2 route once
- [x] T005 Run `pnpm --filter @santa/route-data enrich`, commit the regenerated
      `packages/route-data/data/route.json`; extend `packages/route-data/src/route-data.test.ts`:
      `Σ gifts = 4 150 000 000`, population 8 300 000 000, 341 span lists, at least 25% of total
      flight length over land and at least 10% over sea (sanity), the leg into a stop is over
      land at its end for at least 80% of stops (cities are on land)

**Checkpoint**: data and schema ready; the web app compiles against schema v2.

## Phase 3: User Story 1 - The gift counter reaches the world's population (Priority: P1) 🎯 MVP

**Goal**: counter climbs over land, jumps at stops, ends at exactly the world figure.

**Independent Test**: preview at fixed instants; compare `info-gifts` with values computed from
the route data.

- [x] T006 [US1] Write failing tests, then extend `packages/santa-core/src/journey/state.ts`
      (+ `state.test.ts`) per research R4: timeline `landSecondsPrefix`, `totalLandSeconds`,
      `flightGifts`; `giftsDelivered = stopPrefix[k] + flight(x)` with
      `flight(x) = x >= totalLandSeconds ? F : floor(F × x / totalLandSeconds)`; new
      `overLand: boolean` on `JourneyState` (false outside flight). Tests: 0 before departure,
      exactly `count` after return, a whole-night sweep at 1 s steps on the real route never
      decreases and changes on > 90% of over-land seconds (SC-002), flat on a sea-only leg in a
      fixture, arrival jump equals the stop's gifts, integer at every sample, identical for
      repeated calls
- [x] T007 [P] [US1] Update the web views and tests for the new figures: `apps/web/src/panels/`
      (`InfoPanel`, `StopDetails`, `Summary`, `StatusView` tests that build routes or assume
      gifts only change at stops), and the debug type in `apps/web/src/app/ticker.ts` picks up
      `overLand`. Check that `formatGifts` shows 10-digit figures without overflow on a 320 px
      wide panel (CSS in `apps/web/src/styles/app.css` if needed)
- [x] T008 [US1] Update the e2e expectations that assume step-only counting:
      `apps/web/e2e/live-2d.spec.ts`, `smoke.spec.ts`, `before-after.spec.ts`,
      `view-switch.spec.ts` and the helper `apps/web/e2e/route.ts`. Compute expected counts with
      `getJourneyState` from `@santa/core` (or compare with `__SANTA_STATE__`) instead of summing
      stop gifts; the summary total is `worldPopulation.count`

**Checkpoint**: US1 complete and green on its own.

## Phase 4: User Story 2 - Hearing carols that get louder near Santa (Priority: P2)

**Goal**: carols on by default after first interaction, volume by camera distance, remembered
toggle, paused when hidden.

**Independent Test**: fake audio output; set camera distances and check gain; toggle and reload.

- [x] T009 [P] [US2] Write failing tests, then add `sound: boolean` (default `true`) to
      `ViewPreferences` in `packages/santa-core/src/prefs/prefs.ts` (+ `prefs.test.ts`): parse
      (non-boolean → default), serialize; then `setSound` in `apps/web/src/app/store.ts`
      (+ `store.test.ts`) persisted like the other preferences
- [x] T010 [P] [US2] Write failing tests, then add pure `apps/web/src/audio/volume.ts`
      (+ test) per research R8 and contracts: `NEAR_KM = 1600`, `FAR_KM = 40000`,
      `MAX_GAIN = 0.6`, `STATUS_VIEW_GAIN = 0.3`; `cameraDistanceKm(view, santa)` (reference
      height 900 px, fov 36.87°, pitch and bearing, local east/north offset; centre on Santa at
      pitch 0 gives the altitude; antimeridian-safe longitude difference); `gainForDistance`
      (max at ≤ NEAR, 0 at ≥ FAR, non-increasing, squared log falloff). Tests include SC-003
      (zoom 6 follow vs zoom 1.4 start ≥ 10×) and the 2D/3D identity (same inputs give the same
      gain, SC-005)
- [x] T011 [P] [US2] Write failing tests, then add pure `apps/web/src/audio/policy.ts`
      (+ test): `shouldPlay` is true only when supported, unlocked, enabled, visible and
      phase is `in-flight` or `at-stop` (FR-008, FR-013, FR-014)
- [x] T012 [US2] Source carols: download 3 public-domain recordings (US military band works on
      Wikimedia Commons, MP3 transcodes) into `apps/web/src/audio/assets/`, write
      `apps/web/src/audio/assets/CREDITS.md` (title, performer, source page, licence statement,
      changes) and `apps/web/src/audio/credits.ts` (+ `credits.test.ts`: every file in assets
      is credited and exists, licence is "Public domain" or "CC0 1.0", total size ≤ 8 MB)
- [x] T013 [US2] Write failing tests with fake `AudioContext`/media element factories, then add
      `apps/web/src/audio/carolPlayer.ts` per research R6: lazy context creation in `unlock()`,
      `preload="none"` element, media source, gain node, `setGain` via `setTargetAtTime(…, 0.15)`,
      `setPlaying(false)` ramps to 0 and pauses, playlist order with loop, `error` skips to the
      next track, all tracks failed → `failed` and silent, no throw on unsupported audio
      (FR-015)
- [x] T014 [US2] Add `apps/web/src/audio/cameraProbe.ts` (last `CameraView` or `null`) and
      publish it each frame from `apps/web/src/map/MapView.tsx` (center, zoom, pitch, bearing);
      clear it on unmount
- [x] T015 [US2] Add `apps/web/src/audio/useCarols.ts`, used in `apps/web/src/app/Main.tsx`:
      unlock on the first `pointerdown`/`keydown`/`touchend` (capture, once), subscribe to the
      ticker, each frame compute `shouldPlay` and the gain (probe distance or
      `STATUS_VIEW_GAIN` when no map), drive the player, follow `visibilitychange`, publish
      `window.__SANTA_AUDIO__` per contracts (declare the type next to the other debug globals)
- [x] T016 [US2] Add `apps/web/src/panels/SoundButton.tsx` (+ test): `data-testid="sound-button"`,
      `aria-label="Sound"`, `aria-pressed` = sound on, toggles `setSound`; hidden when audio is
      unsupported; place it with the map controls in `Main.tsx` and in
      `apps/web/src/panels/StatusView.tsx`; style in `apps/web/src/styles/app.css` matching the
      other control buttons, with a speaker icon showing the on/off state and staying within the
      mobile layout (no overlap with existing controls, see `e2e/mobile.spec.ts` patterns)
- [x] T017 [US2] List carol credits plus the population and Natural Earth sources in
      `apps/web/src/panels/About.tsx` (+ `About.test.tsx`)

**Checkpoint**: US2 complete; US1 still green.

## Phase 5: User Story 3 - Seeing gifts fall from the sleigh in 3D (Priority: P3)

**Goal**: wrapped gifts tumble from the sleigh in 3D over land and during stops.

**Independent Test**: 3D preview at a stop and over land: `__SANTA_GIFTS__.active > 0`; over sea
no new releases; 2D none.

- [x] T018 [P] [US3] Write failing tests, then add pure `apps/web/src/map/model/gifts.ts`
      (+ test) per research R9 and contracts: `mulberry32`, `emissionRate` (6/s at a stop,
      1.5/s in flight over land, 0 otherwise; halved for reduced motion), `releasesBetween`
      (grid on simulation time, 0 when time goes back or jumps > 60 s, at most 4 per call, so
      600× preview still drops gifts),
      `spawnGift` (origin at the back of the sleigh from `teamLayout()`, small pop and spread,
      6-colour palette, gold/white ribbon, size 0.8-1.3 × 0.045, spin 2-6 rad/s, none when
      reduced, lifetime 3 s or 1.8 s reduced, air stream `(0, 0, −0.45)` in flight and 0 when
      parked), `giftPose` closed form (drag `k = 1.4`, gravity 0.9, opacity fade from 50%,
      shrink from 60% to 0, `null` after the lifetime). Tests: determinism by seed, falls
      downward over time, drifts back in flight and not when parked, expires, emission cases,
      and a pool helper never exceeds `MAX_GIFTS` active gifts (FR-019, deterministic)
- [x] T019 [US3] Draw gifts in `apps/web/src/map/model/sleighLayer.ts`: shared box geometry and
      merged ribbon and bow geometry, a pool of `MAX_GIFTS` (36, 16 on low quality) groups with
      per-gift materials, a gift group next to the team root using the same model matrix (no bank
      or bob), release per frame from `releasesBetween` on `nowUtc` (new `getNowUtc` option on
      `SleighLayerOptions`, fed from the ticker in `MapView.tsx`), physics on `performance.now()`, reduced motion from
      `matchMedia('(prefers-reduced-motion: reduce)')`, disposal in `onRemove`, keep repainting
      while gifts are active, `onFrame` reports `{ active, released }`, which `MapView.tsx`
      writes to `window.__SANTA_GIFTS__` (0 active in 2D)

**Checkpoint**: all stories complete.

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T020 [P] Add e2e `apps/web/e2e/carols-gifts.spec.ts` (reuse `fixtures.ts`, the preview
      approach of `natural-turns.spec.ts`): counter grows mid-flight over land without an
      arrival; no audio before interaction (`__SANTA_AUDIO__.unlocked === false`), playing after
      a click during the night, gain higher zoomed in than at the start zoom, sound button off
      → `playing` false and survives reload, not playing before departure; 3D at a stop →
      `__SANTA_GIFTS__.active > 0`, 2D → 0. Take a screenshot of the 3D gifts for a visual
      check
- [x] T021 [P] Check that Nginx serves `.mp3` from `/assets/` with the right MIME type and
      immutable caching (`docker/nginx/*.conf*`), and the CSP allows same-origin media
- [x] T022 Update `README.md` (features: carols with sound toggle, world-sized gift count,
      falling gifts; data sources)
- [x] T023 Run `pnpm format:check && pnpm verify && pnpm build`, then e2e on the composed stack
      (`docker compose up -d --build --wait && pnpm e2e`); walk through quickstart.md checks where
      possible (visual check of the gift screenshot). The arm64 image build and the CVE scan run
      in CI (`.github/workflows/ci.yml`) and must be green before merge

## Dependencies & Execution Order

- T001 → T002 → T003 → T004 → T005 → T006 → T007, T008.
- US2: T009, T010, T011 parallel; T012 and T013 independent; T014 → T015 → T016 → T017.
- US3: T018 independent of US2; T019 depends on T006 (`overLand`) and T018.
- T020 depends on all stories; T021 independent; T022, T023 last.

## Parallel Opportunities

- T009, T010, T011, T018 touch different files and can run in parallel once T006 is in.
- T012 (asset sourcing) can run any time.

## Implementation Strategy

MVP = Phases 2-3 (the world-sized counter, visible everywhere). Then carols (US2), then falling
gifts (US3), then e2e and verification. Each phase leaves all tests green.

## Phase 7: Convergence

- [x] T024 Add `[data-testid="sound-button"]` to the phone overlap check in `apps/web/e2e/mobile.spec.ts` (globe controls list) and `.sound-button` to the tappable controls in `apps/web/e2e/tappable.ts`, fixing any overlap found in `apps/web/src/styles/app.css`, per FR-009 / T016 (partial)
- [x] T025 Add a unit test that the status view (no map) shows the sound button and toggles the preference, in `apps/web/src/panels/StatusView.test.tsx`, per FR-009 (partial)
- [x] T026 Sync `specs/007-carols-gifts/contracts/core-and-ui.md` (pool `count`/`forEachSlot`, `giftPoseInto`/`createPose`, player `pauseNow`/`dispose`/`state.ready`, `getNowUtc`/`isReducedMotion` layer options) and `research.md` R9 (toss velocities) with the code, per plan: contracts (partial)

## Phase 8: First-visit defaults (user request, 2026-12-06)

- [x] T027 [US4] Make `DEFAULT_PREFERENCES` the first-visit setup (`view: '3d'`, `basemap: 'satellite'`, `follow: true`, `chase: true`, `sound: true`) and keep per-field fallbacks for saved records (`2d`, `night`, chase off) in `packages/santa-core/src/prefs/prefs.ts` (+ `prefs.test.ts`), per FR-023
- [x] T028 [US4] Update store and storage tests (`apps/web/src/app/store.test.ts`, `apps/web/src/services/preferences.test.ts`): first visit, no-globe fallback, returning visitor without a basemap, per FR-023
- [x] T029 [US4] Add the `firstVisit` e2e option and seed the suite's earlier starting setup in `apps/web/e2e/fixtures.ts`; add `apps/web/e2e/first-visit.spec.ts`; drop the old "first visit starts on night" step from `basemap.spec.ts`, per FR-023
- [x] T030 Update `README.md` for the first-visit view, per FR-023

