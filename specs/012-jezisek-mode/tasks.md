# Tasks: Ježíšek Mode

**Input**: Design documents from `/specs/012-jezisek-mode/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-and-prefs.md, quickstart.md

**Tests**: TDD is mandatory for critical/pure logic (Constitution III); test tasks precede their
implementation. Pure styling and three.js/MapLibre wiring are not unit-tested.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Create folders `packages/santa-core/src/bringer/` and `apps/web/src/bringer/`; no new dependencies (confirm `pnpm audit --audit-level=critical` still passes at the end)

---

## Phase 2: Foundational (blocking)

- [X] T002 [P] Write failing tests in `packages/santa-core/src/route/times.test.ts`: with `scheduleShiftMinutes: 360` on a fixture route, `departureUtc`, `arrivalUtc` (every stop, incl. +14:00 and -11:00 offsets), `departFromStopUtc` and `returnUtc` are exactly 6 h earlier than with the field absent; absent field = unchanged values
- [X] T003 Add optional `scheduleShiftMinutes` ("optional integer 0..720") to `RouteSchema` in `packages/santa-core/src/route/schema.ts` and apply it in `christmasMidnightUtc` usage in `packages/santa-core/src/route/times.ts` (base = `Date.UTC(year, 11, 25) - shift * 60_000`)
- [X] T004 [P] Write failing tests in `packages/santa-core/src/bringer/bringer.test.ts`: `bringerRoute(r, 'santa') === r`; `bringerRoute(r, 'jezisek')` is frozen, memoised (same object twice), has `home` = `BETHLEHEM` `{ lat: 31.7054, lon: 35.2024 }`, `scheduleShiftMinutes` 360, same `stops`/`worldPopulation`, `landSpans[0]` and last `[]` with others unchanged; `getJourneyState(j, y, t)` at sampled instants between first arrival and last take-off has the same `lastStopIndex`, `nextStopIndex` and position as Santa at `t + 6 h`; pre-departure position is Bethlehem, `returned` position is Bethlehem with `giftsDelivered === worldPopulation.count`; gifts never decrease over a sampled night; `travelledPath` starts at Bethlehem; fixture route only (core must not depend on `@santa/route-data`)
- [X] T005 Implement `packages/santa-core/src/bringer/bringer.ts` (`Bringer`, `BRINGERS`, `BETHLEHEM`, `JEZISEK_SHIFT_MINUTES = 360`, `bringerRoute` with WeakMap memo and deep freeze) and export from `packages/santa-core/src/index.ts`
- [X] T006 [P] Write failing tests in `packages/santa-core/src/prefs/prefs.test.ts`: first visit `bringer: 'santa'`; missing/invalid `bringer` → `'santa'`; `'jezisek'` round-trips; serialize always writes `bringer`
- [X] T007 Implement `bringer` in `ViewPreferences`, `DEFAULT_PREFERENCES`, `FIELD_FALLBACKS`, `parsePreferences`, `serializePreferences` in `packages/santa-core/src/prefs/prefs.ts`
- [X] T008 [P] Write failing tests in `packages/santa-core/src/clock/preview.test.ts` for new `createPreviewClock` options `atUtc` (clamped into `[startUtc, endUtc]`), `speed`, `paused`; defaults unchanged
- [X] T009 Implement the options in `packages/santa-core/src/clock/preview.ts`
- [X] T010 Write failing tests in `apps/web/src/app/ticker.test.ts` for `ticker.setRoute(route)`: the next frame and a forced snapshot use the new route
- [X] T011 Implement `setRoute` in `apps/web/src/app/ticker.ts` (publishes a snapshot immediately)
- [X] T012 Write failing tests in `apps/web/src/app/store.test.ts`: `ready()` keeps `baseRoute`, loads `bringer`, sets `route = bringerRoute(base, bringer)`; `setBringer` swaps `route`, persists `bringer`, is a no-op when unchanged; during preview it replaces `previewClock` with one over the new route's departure→return at the same elapsed time since departure, keeping speed and paused state; `startPreview` uses the active route
- [X] T013 Implement `baseRoute`, `bringer`, `setBringer` and persistence in `apps/web/src/app/store.ts`
- [X] T013a Add a real-route check in `packages/route-data/src/route-data.test.ts`: for the committed route, Ježíšek's first arrival is 6 h before Santa's, every arrival is 24 Dec between 16:00 and 20:00 local time (stop `utcOffsetMinutes`), departure stays in the same UTC year, and his journey ends with `giftsDelivered === worldPopulation.count`
- [X] T013b Add `loadSavedBringer()` in `apps/web/src/services/preferences.ts` (+ test): reads only the `bringer` field from stored prefs without needing the route (`'santa'` when missing/invalid/unreadable); `apps/web/src/app/store.ts` initial `bringer` uses it so the loading and error screens and the theme attribute are right from the first paint
- [X] T014 Wire `apps/web/src/app/Main.tsx`: runtime `useMemo` keyed on `baseRoute`; effect calling `ticker.setRoute(route)` when the active route changes; pass the active route to `MapView`; expose `window.__SANTA_BRINGER__`

**Checkpoint**: switching the store's bringer moves the whole simulation to Ježíšek's schedule.

---

## Phase 3: User Story 1 – Choose who to observe (P1) 🎯 MVP

**Goal**: a persisted two-option switch and every text naming the chosen gift-bringer.

**Independent Test**: first visit shows Santa; choose Ježíšek; texts change; reload keeps it; switch back.

- [X] T015 [P] [US1] Write failing tests in `apps/web/src/bringer/bringer.test.ts` for `BRINGER_TEXT`: santa `{ name: 'Santa', possessive: "Santa's", home: 'the North Pole', soundName: 'Sleigh bells' }`, jezisek `{ name: 'Ježíšek', possessive: "Ježíšek's", home: 'Bethlehem', soundName: 'Bell' }` and the home phrases "at the North Pole" / "in Bethlehem"
- [X] T016 [US1] Implement `apps/web/src/bringer/bringer.ts` and the `useBringer()` hook in `apps/web/src/bringer/useBringer.ts`
- [X] T017 [P] [US1] Write failing tests in `apps/web/src/bringer/BringerToggle.test.tsx`: `role="radiogroup"` named "Gift-bringer", two radios "Santa"/"Ježíšek" with `aria-checked` following the store, click and Space/Enter select, ArrowLeft/ArrowRight move the selection, `data-testid`s per contract
- [X] T018 [US1] Implement `apps/web/src/bringer/BringerToggle.tsx` (gold fill + check mark on the chosen option) and mount it in `apps/web/src/app/Main.tsx` (top controls next to view/basemap toggles) and `apps/web/src/panels/StatusView.tsx`; style in `apps/web/src/styles/app.css`
- [X] T019 [US1] Replace gift-bringer names via `useBringer()` in `apps/web/src/panels/Countdown.tsx`, `Summary.tsx`, `InfoPanel.tsx`, `StopDetails.tsx`, `MyLocation.tsx`, `StatusView.tsx`, `FollowButton.tsx`, `ChaseButton.tsx`, `SoundButton.tsx` (label `${soundName} on/off`), `Notices.tsx`/`apps/web/src/app/notices.ts` where a notice names Santa, the loading and error screens in `apps/web/src/app/App.tsx` ("Getting Santa's sleigh ready…" → Ježíšek: "Ježíšek is on his way…"; "Santa's route got tangled" → "Ježíšek's route got tangled"), and the map's aria-label in `apps/web/src/map/MapView.tsx` ("Map of {possessive} journey"); update the affected component tests so Santa texts stay identical and add one Ježíšek case each where the text changes
- [X] T020 [US1] Add the About sentence "Ježíšek is the Czech Christmas gift-bringer, the Christ Child, who brings gifts on Christmas Eve evening." in `apps/web/src/panels/About.tsx` (+ test)
- [X] T021 [US1] Set `data-bringer` on `document.documentElement` (effect in `apps/web/src/app/App.tsx`) and on the map container in `apps/web/src/map/MapView.tsx`

**Checkpoint**: MVP – the choice works end to end (Santa visuals still shown for both until US3/US4).

---

## Phase 4: User Story 2 – Ježíšek on his own evening schedule (P1)

**Goal**: all time-based screens follow Ježíšek's schedule, incl. preview and My location.

**Independent Test**: preview mid-night; Ježíšek's stop at T equals Santa's at T + 6 h; arrival times ~18:00 local.

- [X] T022 [US2] Verify and, where needed, fix every time consumer to read the active route from the store (no direct `baseRoute` use): `apps/web/src/panels/Countdown.tsx`, `StopDetails.tsx`, `MyLocation.tsx`, `Summary.tsx`, `apps/web/src/app/previewGuard.ts`; add a StopDetails test that shows Ježíšek's arrival time 6 h earlier
- [X] T023 [US2] Make `apps/web/src/map/MapView.tsx` re-attach journey layers on route change without stale state (fresh updater writes every visited flag; area ring kept); confirm `updateMap.test.ts` covers the first-frame full write

---

## Phase 5: User Story 3 – A respectful child in light (P1)

**Goal**: the 3D child-in-light group with angels and glow, flat picture in 2D, gifts floating down.

**Independent Test**: zoom in on the globe: child, halo, cloud, two angels, glow; no sleigh; 2D picture.

- [X] T024 [P] [US3] Write failing tests in `apps/web/src/map/model/jezisekModel.test.ts`: `buildJezisek()` returns a root with named parts `child`, `robe`, `halo`, `cloud`, `angel-left`, `angel-right`, `glow`; halo above/behind the child's head; cloud below the child; angels to either side and behind; bounding box fits inside the team's length from `teamLayout()`; glow extent ≤ 2× the group's extent and uses additive blending with `depthWrite: false`; no part named like a sleigh or reindeer
- [X] T025 [US3] Implement `apps/web/src/map/model/jezisekModel.ts` from three.js primitives (white robe with gold hem, skin-tone head, golden hair, gold halo torus, white cloud of merged spheres, angels with white robes, gold halos and two ellipsoid wings each, radial-gradient glow quad)
- [X] T026 [P] [US3] Write failing tests in `apps/web/src/map/model/jezisekAnimation.test.ts`: `jezisekPose(tS, still)` returns `{ bob, wingAngle }` with bob within ±3 % at 0.5 Hz and wings within ±25° at 1.6 Hz; `still` → both 0
- [X] T027 [US3] Implement `apps/web/src/map/model/jezisekAnimation.ts`
- [X] T028 [US3] Write failing tests in `apps/web/src/map/model/gifts.test.ts`: `wrappingFor('santa')` = `WRAPPING`, `wrappingFor('jezisek')` = `SOFT_WRAPPING` (white, cream, gold, ivory) with gold/white ribbons only; `releasePointFor('jezisek')` is below the child (inside the cloud), Santa's unchanged
- [X] T029 [US3] Implement `SOFT_WRAPPING`, `wrappingFor`, `releasePointFor` in `apps/web/src/map/model/gifts.ts`
- [X] T030 [US3] Extend `apps/web/src/map/model/sleighLayer.ts`: `getBringer()` option; build the Ježíšek group lazily; toggle visibility of team vs group; apply `jezisekPose` (bob, wing rotation) each frame; falling gifts from `releasePointFor`, recoloured from `wrappingFor` on bringer change; report parts through `onParts` on change; rebuild after context restore; pass `getBringer` from `apps/web/src/map/MapView.tsx`
- [X] T031 [P] [US3] Draw `apps/web/public/icons/jezisek.svg` (top-down: white cloud, child in white robe, golden hair, gold halo ring, small angels' wings either side, pointing up = direction of travel)
- [X] T032 [US3] In `apps/web/src/map/layers.ts` load the `jezisek` icon and add `applyBringerStyle(map, bringer)` that sets the Santa layer's `icon-image` (`sleigh` / `jezisek`); tests in `apps/web/src/map/layers.test.ts`; call it from `MapView.tsx` on attach and on bringer change

---

## Phase 6: User Story 4 – Golden stardust trail and soft gifts (P2)

**Goal**: white-gold stardust trail and soft-palette visited gifts in both views.

**Independent Test**: mid-night; trail is a white-gold ribbon with drifting sparkles (still under reduced motion); visited gifts white/cream/gold.

- [X] T033 [P] [US4] Write failing tests in `apps/web/src/map/stardust.test.ts`: `stardustFrame(step, still)` returns `LIGHTS_WIDTH × LIGHTS_HEIGHT` RGBA pixels; the ribbon centre row is warm white, edges gold, outside transparent; no pixel is red, green or blue-dominant; sparkle brightness changes between consecutive steps and the brightest sparkle moves forward; `still` frames are identical for every step; cached variant returns the same object for the same key
- [X] T034 [US4] Implement `apps/web/src/map/stardust.ts` (`STARDUST_IMAGE`, `stardustFrame`, `cachedStardustFrame`)
- [X] T035 [US4] Extend `apps/web/src/map/giftIcons.ts` with soft icons `gift-soft-N` from `SOFT_WRAPPING` (+ test in `apps/web/src/map/giftIcons.test.ts`)
- [X] T036 [US4] Extend `applyBringerStyle` in `apps/web/src/map/layers.ts`: `line-pattern` `lights` ↔ `stardust`, glow colour gold ↔ warm white `#fff1c1`, visited-gift and pop `icon-image` prefix `gift-` ↔ `gift-soft-`; add the stardust image and soft gift images in `addJourneyLayers`; tests in `layers.test.ts`
- [X] T037 [US4] In `apps/web/src/map/MapView.tsx` make the trail animator write the active bringer's frames (lights or stardust) and expose `data-trail`; 3D visited gifts recoloured with `wrappingFor(bringer)` in `sleighLayer.ts`

---

## Phase 7: User Story 5 – Little bell and gentle sacral theme (P2)

**Goal**: the little bell replaces sleigh bells for Ježíšek; the interface turns night-blue, white and gold.

**Independent Test**: choose Ježíšek; soft rings in flight, 3 strikes on arrival; "Bell on"; star ornaments, no holly.

- [X] T038 [P] [US5] Write `apps/web/scripts/make-little-bell.ts` (additive synthesis: fundamental 1568 Hz, partial ratios 1, 2.32, 4.25, 6.63, decays 1.2, 0.6, 0.35, 0.2 s, 3 ms attack, 1.6 s, mono 22.05 kHz 16-bit WAV) and generate `apps/web/src/audio/assets/little-bell.wav`
- [X] T039 [US5] Add `LITTLE_BELL_CREDIT` (title "Little bell", author "Santa Observer (synthesised)", licence `CC0 1.0`, sourceUrl the script's repo path) in `apps/web/src/audio/credits.ts`, entry in `apps/web/src/audio/assets/CREDITS.md`, About credit list; keep `credits.test.ts` passing (budget, every file credited)
- [X] T040 [P] [US5] Write failing tests in `apps/web/src/audio/littleBell.test.ts` per data-model "Little-bell schedule": flying rings every 4–7 s from the seeded rng at level 0.5; arrival → strikes at now, +0.4, +0.8 (level 1); a second arrival within 8 s rings nothing; parked rings nothing after the arrival ring; silent resets; no strike is ever before `now` after a long gap (no burst)
- [X] T041 [US5] Implement `apps/web/src/audio/littleBell.ts`
- [X] T042 [US5] Write failing tests in `apps/web/src/audio/bellPlayer.test.ts` for `setVoice('little-bell')` (loop stops, single copies start at strike times with level × distance gain, `state.strikes` counts them), `arrive()`, both clips loaded on unlock, switching back to `'sleigh'` resumes the loop; sleigh behaviour unchanged
- [X] T043 [US5] Implement the second voice in `apps/web/src/audio/bellPlayer.ts`
- [X] T044 [US5] In `apps/web/src/audio/useSleighBells.ts` select the voice from the store's bringer, call `arrive()` when `stopsVisited` grows while the phase is `at-stop`, expose `voice` and `strikes` in `window.__SANTA_AUDIO__`
- [X] T045 [P] [US5] Write failing tests in `apps/web/src/festive/palette.test.ts` that every `TEXT_PAIRS` pair meets WCAG AA (4.5:1) in `SACRAL_PALETTE` as well as `PALETTE`
- [X] T046 [US5] Add `SACRAL_PALETTE` in `apps/web/src/festive/palette.ts` and `:root[data-bringer='jezisek']` overrides in `apps/web/src/styles/app.css` (night-blue/white/gold tokens, gold-white stripe instead of candy stripe, 8-point gold star SVG instead of holly; move Santa-specific hard-coded colours behind tokens)

---

## Phase 8: Polish & Cross-Cutting

- [X] T047 Write `apps/web/e2e/jezisek.spec.ts`: first visit Santa; choose Ježíšek → `data-bringer`, texts, `__SANTA_BRINGER__`; reload keeps it; at a fixed injected instant Ježíšek's `__SANTA_STATE__.lastStopIndex` equals Santa's at +6 h; 3D model parts are the Ježíšek parts; `data-trail="stardust"`; sound button reads "Bell on"; switching back restores Santa texts, parts and `data-trail="lights"`
- [X] T048 Run `pnpm verify`, `pnpm format:check` and the full e2e suite (`pnpm e2e`); fix regressions so Santa's behaviour is unchanged (FR-022)
- [X] T049 Update `README.md` feature list with Ježíšek mode
- [X] T050 Walk through `specs/012-jezisek-mode/quickstart.md` with a frame-rate spot check in Ježíšek mode (FR-023, SC-008: no low-quality drop on the laptop) and a forced WebGL context loss/restore with Ježíšek shown;
  the quickstart (dev server + screenshots of both bringers in 2D and 3D) and fix visual issues

---

## Dependencies & Execution Order

- Setup → Foundational (T002–T014) → user stories.
- US1 depends on Foundational. US2 depends on US1's store wiring (T014) only.
- US3, US4, US5 depend on Foundational + T021 (`data-bringer`) and can proceed in any order; T032 and T036 both edit `applyBringerStyle` (do T032 first).
- Polish after all stories.

## Parallel Examples

- Foundational: T002, T004, T006, T008 (different test files).
- US3: T024, T026, T031 in parallel; then T025, T027, T029; then T030, T032.
- US5: T038, T040, T045 in parallel.

## Implementation Strategy

MVP = Phases 1–3 (switch + schedule + texts). Then US2 checks, US3 figure, US4 trail/gifts,
US5 sound/theme, each a shippable increment; one PR at the end per the user's instruction.

---

## Phase 9: Convergence

- [X] T051 Set `document.documentElement.dataset.bringer` from `loadSavedBringer()` in `apps/web/src/main.tsx` before the first render, so a returning Ježíšek visitor never sees one frame of Santa's theme per FR-020 (partial)
