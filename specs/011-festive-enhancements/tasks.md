# Tasks: Festive Enhancements

**Input**: Design documents from `/specs/011-festive-enhancements/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-and-prefs.md, quickstart.md

**Tests**: TDD is mandatory for critical/pure logic (Constitution III); test tasks precede their
implementation. Pure styling and three.js/MapLibre wiring are not unit-tested.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Add `@fontsource/mountains-of-christmas` (~5.3) to `apps/web/package.json` dependencies and install with `pnpm install` (lockfile updated); confirm `pnpm audit --audit-level=critical` passes

---

## Phase 2: Foundational (blocking)

- [X] T002 [P] Write failing tests for the `snow` preference in `packages/santa-core/src/prefs/prefs.test.ts`: first visit `snow: true`; saved prefs missing/invalid `snow` → `true`; `false` round-trips; serialize always writes `snow`
- [X] T003 Implement `snow` in `ViewPreferences`, `DEFAULT_PREFERENCES`, `FIELD_FALLBACKS`, `parsePreferences`, `serializePreferences` in `packages/santa-core/src/prefs/prefs.ts`
- [X] T004 Add `snow`, `renderQuality` (`'high' | 'low'`, default `'high'`), `setSnow` (persists) and `setRenderQuality` to `apps/web/src/app/store.ts`; load `snow` in `ready()` and write it in `persist()`; extend store tests where they cover persistence
- [X] T005 Mirror quality into the store from `apps/web/src/map/MapView.tsx` (`useAppStore.getState().setRenderQuality(quality)` whenever quality changes)
- [X] T006 [P] Write failing tests in `apps/web/src/map/giftMarkers.test.ts` for `giftColourIndex(stopIndex) = stopIndex mod 6`, `flatGiftsVisible(presentation, view)` (same as `santaIconVisible`) and `createPopTracker({ maxConcurrent: 3, durationMs: 700 })`: rises of 1..3 with animate start pops; rise > 3 starts none; animate=false starts none; at most 3 run (oldest dropped); falling visited count drops pops of unvisited stops; pops end after 700 ms; `scale()` is 1 when not popping, 0 at start, peaks about 1.35, ends at 1
- [X] T007 Implement `apps/web/src/map/giftMarkers.ts` to pass T006 (reuse `WRAPPING` from `apps/web/src/map/model/gifts.ts` for colours)

**Checkpoint**: prefs, store and gift-marker logic ready.

---

## Phase 3: User Story 1 – Visited cities are marked with gifts (P1) 🎯 MVP

**Goal**: flat gift pictures on visited stops (2D + 3D fallback) and 3D gift boxes in the globe, with pops.

**Independent Test**: preview mid-night; every visited stop has a gift in both views, no upcoming one; an arrival pops.

- [X] T008 [P] [US1] Create `apps/web/src/map/giftIcons.ts`: `giftSvg(paper, ribbon)` returning a 64×64 SVG string (box seen from slightly above, ribbon cross, bow) and `giftIconSources()` returning 6 `{ id: 'gift-N', url: data URL }` from `WRAPPING` (ribbon gold, red on gold or white paper)
- [X] T009 [US1] Write failing tests in `apps/web/src/map/layers.test.ts`: `addJourneyLayers` adds `visited-gifts` symbol layer on `stops` (icon-image by `index % 6`, opacity from `visited` and not `popping` feature state, overlap allowed), a `gift-pops` source + symbol layer with `icon-size` from `scale`, the stops circle layer hides visited dots (opacity 0 when visited), loads 6 gift images; `setFlatGiftsVisible(map, visible)` toggles both gift layers' visibility; `giftPopsCollection(route, pops)` builds point features with `scale`
- [X] T010 [US1] Implement the gift layers, images, `setFlatGiftsVisible` and `giftPopsCollection` in `apps/web/src/map/layers.ts` (gift layers above `stops`, below `santa`)
- [X] T011 [US1] Write failing tests in `apps/web/src/map/updateMap.test.ts`: the updater feeds a pop tracker (injected `animate()` and monotonic clock), calls `sink.setPopping(index, bool)` as pops start/end and `sink.setPops(collection)` each frame while pops run and once with an empty collection after the last ends; time jumps (rise > 3) start no pops
- [X] T012 [US1] Implement pop handling in `apps/web/src/map/updateMap.ts` (options `animate?: () => boolean`; sink `setPopping`, `setPops`; expose `pops()` for the 3D layer: list of `{ stopIndex, scale }`)
- [X] T013 [US1] Wire in `apps/web/src/map/MapView.tsx`: sink `setPopping` (feature state), `setPops` (`gift-pops` source), `animate` = quality high; `data-visited-gifts` (= stops visited) and `data-flat-gifts` on the map container; `setFlatGiftsVisible(flatGiftsVisible(presentation, view))` in the model `sync`
- [X] T014 [P] [US1] Write failing tests in `apps/web/src/map/model/visitedGifts.test.ts` for `giftSizePx(zoom, viewport)` (= max(6, 0.1 × sizePx), always < sizePx) and `createGiftPlacer(stops).place(index, frame, scale, out, offset)` in globe, blended and mercator placement (box base on the surface, scale = size), returning false behind the globe; gifts nearer the camera than the map centre (`centreW`) are shrunk by their depth ratio
- [X] T015 [US1] Implement `apps/web/src/map/model/visitedGifts.ts` (pure, reusing `globeModelMatrix`, `mercatorModelMatrix`, `blendMatrices`, `isAboveHorizon`, `surfaceFrame` from `placement.ts` and `pxToGlobeUnits`/`pxToMercatorUnits` from `size.ts`)
- [X] T016 [US1] Draw visited 3D gifts in `apps/web/src/map/model/sleighLayer.ts`: two `InstancedMesh` (paper box, ribbon+bow) with 340 (route length) instances, `MeshBasicMaterial({ vertexColors: true })` with baked face shade, per-instance colour `giftColourIndex`; per frame write each visited, above-horizon stop's clip matrix (blended like the sleigh) as instance matrix and identity camera for this pass; pop scale from new option `getPops()`; new option `getVisitedCount()`; report `window.__SANTA_GIFTS_3D__ = { shown }` via `onFrame`; dispose in `onRemove`
- [X] T017 [US1] Pass `getVisitedCount` and `getPops` from `apps/web/src/map/MapView.tsx` into `createSleighLayer`
- [X] T018 [US1] E2E in `apps/web/e2e/festive.spec.ts`: at a fixed preview instant mid-night, 2D `data-visited-gifts` equals the info panel's visited count and `data-flat-gifts=visible`; in 3D with the model ready `data-flat-gifts=hidden` and `__SANTA_GIFTS_3D__.shown > 0`

**Checkpoint**: US1 independently demonstrable.

---

## Phase 4: User Story 2 – A sleigh that looks like Santa's sleigh (P1)

**Goal**: procedural sleigh, seated Santa with reins, sack of gifts; matching 2D picture.

**Independent Test**: 3D zoomed in: Santa seated in front, reins to reindeer, sack behind; 2D picture matches.

- [X] T019 [P] [US2] Write failing tests in `apps/web/src/map/model/sleighModel.test.ts`: `sleighAnchors()` invariants (hip ≥ bench top, hands in front of sack, harness in front of hands, sack centre behind Santa, all within the sleigh band); `buildSleigh()` returns a Group with named children `sleigh-body`, `runners`, `bench`, `santa`, `reins`, `sack`; each rein's first point is within 0.01 of a hand and its last within 0.01 of a harness point; Santa's bounding box is above the bench and in front of the sack
- [X] T020 [US2] Update `apps/web/src/map/model/layout.ts` (+ `layout.test.ts`): remove the GLB `SOURCE.sleigh`/`SOURCE.santa` scaling; expose `sleighBand` (back/front z, team units) and `harness` (rear pair z and x offsets) used by the builder; reindeer rows unchanged
- [X] T021 [US2] Implement `apps/web/src/map/model/sleighModel.ts`: `sleighAnchors(layout)` and `buildSleigh(layout)` per research R4 (extruded scrolled body red with gold tube trim, curled tube runners with struts, bench, seated Santa: legs, boots, torso, white trim, belt + buckle, head, beard, hat + brim + bobble, arms to mittens; two sagging tube reins to the harness; lathe sack with tied neck plus 4-5 wrapped boxes), shared geometries, self-glow emissive like `recolour`
- [X] T022 [US2] Use the builder in `apps/web/src/map/model/sleighLayer.ts`: load only `reindeer.glb`, add `buildSleigh()`, publish `window.__SANTA_MODEL_PARTS__` (child names) when loaded; move falling-gift release point to `sleighAnchors().sackTop` in `apps/web/src/map/model/gifts.ts` (keep its tests green, update constants test if needed)
- [X] T023 [US2] Delete `apps/web/src/map/model/assets/sleigh.glb` and `santa.glb`; remove their rows from `apps/web/src/map/model/assets/CREDITS.md` and `apps/web/src/map/model/credits.ts`; update `credits.test.ts`, About panel credits and `apps/web/e2e/sleigh-model.spec.ts` (only `reindeer.glb` is downloaded, and never in 2D)
- [X] T024 [P] [US2] Redraw `apps/web/public/icons/sleigh.svg` top-down, pointing up (north = heading 0): red scrolled sleigh body with gold trim and runners, Santa seated at the front (red coat, white-trimmed hat with bobble seen from above), reins running forward, brown sack with coloured gifts at the back; same viewBox/size as before
- [X] T025 [US2] E2E in `apps/web/e2e/festive.spec.ts`: 3D model ready exposes `__SANTA_MODEL_PARTS__` containing `santa`, `reins`, `sack`, `sleigh-body`, `runners`, `bench`

---

## Phase 5: User Story 3 – A trail of Christmas lights (P2)

**Goal**: flown path as a twinkling, chasing string of lights; still under reduced motion/low quality.

**Independent Test**: lights step changes over time in high quality, stays fixed in low.

- [X] T026 [P] [US3] Write failing tests in `apps/web/src/map/lights.test.ts` for `lightsFrame(step, still)`: 96×40 RGBA; bulb centres at x = 12, 36, 60, 84 (×2 px) coloured red, green, gold, blue in that order (hue check); wire pixels dark green between bulbs; `still` → all bulbs at full brightness and independent of step; consecutive steps differ; the brightest bulb index advances by +1 (towards +x, i.e. towards Santa) per step; `LIGHTS_STEP_MS = 250`
- [X] T027 [US3] Implement `apps/web/src/map/lights.ts` (`lightsFrame`, `LIGHTS_STEP_MS`, `LIGHTS_IMAGE = 'lights'`, `LIGHTS_PIXEL_RATIO = 2`)
- [X] T028 [US3] Update `apps/web/src/map/layers.ts` (+ tests): add `travelled-glow` (warm wide blurred line, opacity ~0.35) under `travelled`; `travelled` uses `line-pattern: 'lights'`, width 10; add the `lights` image (still frame) before the layer so the line never draws without it
- [X] T029 [US3] Write failing tests in `apps/web/src/map/lights.test.ts` for `createLightsAnimator({ setFrame, schedule })` with an injected interval scheduler (no real timers): `setQuality('high')` starts stepping every `LIGHTS_STEP_MS` and calls `setFrame(step, false)` with increasing steps; `setQuality('low')` stops and calls `setFrame(0, true)` once; `dispose()` cancels; then implement it in `apps/web/src/map/lights.ts`
- [X] T030 [US3] Wire the animator in `apps/web/src/map/MapView.tsx` (`map.updateImage('lights', lightsFrame(step, still))`, `data-lights-step` and `data-lights-still` on the container; quality changes forwarded; disposed on unmount / context loss / style rebuild) and add an e2e in `apps/web/e2e/festive.spec.ts` that with `reducedMotion: 'reduce'` `data-lights-still=true` and the `travelled` layer uses the `lights` pattern (no timing assertions, Constitution III)

---

## Phase 6: User Story 4 – A Christmas interface (P2)

**Goal**: festive palette, font, decorations, snowfall with a remembered switch.

**Independent Test**: festive look on every screen; snowflake button stops snow and persists.

- [X] T031 [P] [US4] Write failing tests in `apps/web/src/festive/palette.test.ts`: `contrastRatio(a, b)` matches WCAG for black/white (21) and equal colours (1); every text pair in `TEXT_PAIRS` (text/muted/gold on night and panel, white on red and green buttons) ≥ 4.5
- [X] T032 [US4] Implement `apps/web/src/festive/palette.ts` (`PALETTE` tokens per research R7, `TEXT_PAIRS`, `contrastRatio`)
- [X] T033 [P] [US4] Write failing tests in `apps/web/src/festive/snow.test.ts`: `flakeCount(width)` 80 / 40 below 600; `createFlakes(seed, w, h)` deterministic, radius 1-3, alpha 0.45-0.9, crossing time `h / speed` in [8, 16] s; `stepFlakes` moves down, wraps to top when past bottom, caps dt at 100 ms, allocates no new flakes
- [X] T034 [US4] Implement `apps/web/src/festive/snow.ts`
- [X] T035 [US4] Implement `apps/web/src/festive/Snowfall.tsx`: canvas `position: fixed; inset: 0; pointer-events: none; aria-hidden`; active iff `snow && !reducedMotion && renderQuality === 'high'` (reduced motion from `matchMedia`, live); rAF loop with `stepFlakes`, resize-aware, devicePixelRatio-aware; unmounted when inactive; sets `data-snow` (`on`/`off`) on its own overlay element
- [X] T036 [P] [US4] Write failing tests in `apps/web/src/festive/SnowButton.test.tsx`: renders "Snowfall" button with `aria-pressed` reflecting store `snow`, title "Snowfall on"/"Snowfall off", toggles store and persists
- [X] T037 [US4] Implement `apps/web/src/festive/SnowButton.tsx` (snowflake SVG icon) and place it next to `SoundButton` in the map controls and in `apps/web/src/panels/StatusView.tsx`; mount `<Snowfall/>` in `apps/web/src/app/App.tsx`
- [X] T038 [US4] Import the font in `apps/web/src/main.tsx` (`@fontsource/mountains-of-christmas/400.css`, `700.css`) and restyle `apps/web/src/styles/app.css`: palette CSS variables (same values as `palette.ts`), heading/title/countdown font `'Mountains of Christmas', Georgia, serif`, pine panels with candy-stripe top border and holly sprig `::before` (pointer-events none, outside content), festive buttons (pine with gold border, red when pressed), gold focus rings, snow canvas z-order; update `apps/web/src/map/style.ts` sky colour only if it keeps label contrast
- [X] T039 [US4] Credit the font (Mountains of Christmas, Tart Workshop, Apache-2.0) in `apps/web/src/panels/About.tsx` (+ test)
- [X] T040 [US4] E2E in `apps/web/e2e/festive.spec.ts`: first visit `data-snow=on`; click snow button → `off`, reload → still `off`, `aria-pressed=false`; with `reducedMotion: 'reduce'` → `off` while button stays pressed; the info headline's computed font-family contains "Mountains of Christmas"; buttons still clickable (follow button toggles) with snow on

---

## Phase 7: Polish & Cross-Cutting

- [X] T041 Run `pnpm verify` and `pnpm e2e`; fix any regressions in existing unit/e2e tests (layer ids, colours, GLB requests, screenshots)
- [X] T042 Check context-restore e2e (`apps/web/e2e/context-restore.spec.ts`) still passes: lights image, gift images and 3D gifts come back after restore
- [X] T043 Visual check with the dev server (2D, 3D, night map and satellite map for the trail and gifts per FR-020, status view) and screenshots; adjust sizes/colours for readability
- [X] T045 Performance check (FR-030, SC-008): `apps/web/e2e/quality.spec.ts` still passes; per-frame code in `sleighLayer.ts` (3D gifts) and `snow.ts` allocates nothing per frame (review)
- [X] T044 Run `pnpm format` and update `README.md` features list (gifts, sleigh, lights, festive UI, snow switch)

---

## Dependencies & Execution Order

- Setup (T001) → Foundational (T002-T007) → user stories.
- US1 depends on T006-T007; US2 independent of US1 except both edit `sleighLayer.ts` (do US1 T016 before T022, sequentially).
- US3 independent (edits `layers.ts` after US1's T010).
- US4 depends on T003-T005 only.
- Polish last.

## Parallel Opportunities

- T002 ‖ T006 (different files); T008 ‖ T014 ‖ T019 ‖ T024 ‖ T026 ‖ T031 ‖ T033 ‖ T036 (pure modules/tests/assets in separate files).

## Implementation Strategy

MVP = Phase 1-3 (gifts on visited cities). Then US2 (sleigh), US3 (lights), US4 (interface), each
verified by its independent test before moving on; polish and full CI run at the end.

## Phase 8: Convergence

- [X] T046 Give the loading and error screens a festive decoration (candy-cane stripe and holly sprig around their content) in `apps/web/src/styles/app.css` so every screen shows one per SC-005, US4/AC1 (partial)
