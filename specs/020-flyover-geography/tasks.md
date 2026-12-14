---
description: "Task list for Flyover Geography"
---

# Tasks: Flyover Geography

**Input**: Design documents from `/specs/020-flyover-geography/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-and-data.md,
quickstart.md

**Tests**: TDD is mandatory for critical logic (constitution III): the place schema, the flyover
lookup, the name normalisation, the label feature builders, the layer/zoom plan, the basemap
paint, the panel row and the store selection get failing tests first. No timing tests.

**Organization**: by user story. The place data (schema, generator, committed file, loader) is
shared by all three stories and is built in the Foundational phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- **[Story]**: the user story (US1 to US3)

---

## Phase 1: Setup

- [ ] T001 Add `@turf/boolean-point-in-polygon` (same `^7.5.1` as route-data) to packages/santa-core/package.json dependencies, and `@turf/simplify` (^7.5.1) and `polylabel` (aged 2.x, with types if not bundled) to packages/route-data/package.json devDependencies; `pnpm install`; make sure no `minimumReleaseAgeExclude` entry lands in pnpm-workspace.yaml. Check `polylabel`'s last release or maintainer commit is within 12 months (constitution IV); if not, drop it and compute label points with `@turf/point-on-feature` / `@turf/center-of-mass` (turf 7.5) instead

---

## Phase 2: Foundational (place data, blocks every story)

- [ ] T002 [P] Write failing tests for the place schema in packages/santa-core/src/flyover/places.test.ts: `version` literal 1; areas non-empty with unique ids; `kind` one of `'continent' | 'ocean' | 'sea' | 'lake' | 'country' | 'region'`; `areaKm2` > 0; `bbox` 4 numbers; landmarks "50-70 entries; ids unique", `kind` `'natural' | 'built'`, `at` "lon in [-180, 180], lat in [-90, 90]", `fact` "1-140 characters"; rejects bad data with a readable error
- [ ] T003 Implement the types and `parsePlaces` (valibot) in packages/santa-core/src/flyover/places.ts and export from packages/santa-core/src/flyover/index.ts and packages/santa-core/src/index.ts
- [ ] T004 [P] Write failing tests for name normalisation in packages/route-data/scripts/placeNames.test.ts: all-caps to title case keeping "of", "the", "and" lower ("PLATEAU OF TIBET" → "Plateau of Tibet"), overrides ("CAUCASUS MTS." → "Caucasus Mountains", "PENÍNSULA IBÉRICA" → "Iberian Peninsula", "North Pacific Ocean" → "Pacific Ocean", "South Atlantic Ocean" → "Atlantic Ocean"), region type mapping from Natural Earth `FEATURECLA` to `regionType`
- [ ] T005 Implement packages/route-data/scripts/placeNames.ts to pass T004
- [ ] T006 [P] Write packages/route-data/data/landmarks.json: 60 landmarks (id, name, country, kind natural|built, at [lon, lat], fact ≤ 140 characters, written for this project), at least 5 per inhabited continent (Europe, Asia, Africa, North America, South America, Oceania), plus Antarctica optional
- [ ] T007 Implement the generator packages/route-data/scripts/places.ts per research R1, R2, R4, R5: download the Natural Earth files named in R1 (into a temp dir), filter (`scalerank <= 2`, drop region names equal to a country name), normalise names, round coordinates to 2 decimals, simplify with tolerance 0.05°, drop degenerate rings, compute `bbox`, `areaKm2` (turf area of the unsimplified geometry) and polylabel label points (with continent/ocean overrides), add rivers and landmarks, validate with `parsePlaces`, write packages/route-data/data/places.json and print raw and gzip size; add the `"places": "node scripts/places.ts"` script to packages/route-data/package.json
- [ ] T008 Run `pnpm --filter @santa/route-data places` and commit the generated packages/route-data/data/places.json; check it is under 600 KB gzip
- [ ] T009 Write failing tests then add `placesUrl` and `loadPlaces(fetch)` (validated with `parsePlaces`, throws on HTTP errors) to packages/route-data/src/index.ts, tests in packages/route-data/src/places.test.ts including: the committed file validates and its gzip size is under 600 KB (SC-005)
- [ ] T010 Add `places` (`{ data, index } | 'loading' | 'failed'`, initial 'loading') and `selectedLandmark: string | null` with `selectLandmark(id)` (clears `selectedStopIndex`; `selectStop` clears `selectedLandmark`) to apps/web/src/app/store.ts, test-first in apps/web/src/app/store.test.ts
- [ ] T011 Load the place data after the first render in apps/web/src/geo/usePlaces.ts, called from apps/web/src/app/App.tsx: `loadPlaces()` → build the index → `places`; on any error `places = 'failed'` (no notice shown, FR-017)
- [ ] T011a Independent review of the Phase 2 diff (constitution per-task loop, max 3 rounds)

---

## Phase 3: User Story 1 - Know what lies below (P1) 🎯 MVP

**Goal**: a "Flying over" row in the panel naming what is below the gift-bringer.

**Independent test**: fixed instants over France, the Pacific, the Mediterranean, the Sahara read
the expected text; delivering at a stop hides the row.

- [ ] T012 [P] [US1] Write failing tests for the lookup with small synthetic polygons in packages/santa-core/src/flyover/flyover.test.ts: lake beats country ("<lake> · <country>"), sea beats ocean (smallest marine wins), smallest region wins ("<region> · <country>"), country without region ("<country> · <continent>"), country without continent ("<country> · <nearest ocean>"), land in no country (continent name), nothing (nearest ocean by great-circle distance), points with lon ±180 and lat ±90, a polygon with a hole
- [ ] T013 [US1] Implement `createFlyoverIndex` and `flyoverText` in packages/santa-core/src/flyover/flyover.ts (bbox prefilter, `@turf/boolean-point-in-polygon`, separator " · ")
- [ ] T014 [US1] Add the SC-001 table of at least 20 real positions against the committed data in packages/route-data/src/places.test.ts (France, Brazil, Algeria/Sahara, Himalayas, Alps, Pacific, Atlantic, Indian Ocean, Mediterranean, Caribbean, Lake Victoria, Antarctica, North Pole → "Arctic Ocean", near the date line in Fiji/Pacific, Australia, Greenland, Iceland, Japan, Egypt, Canada) and fix the generator or overrides until all pass
- [ ] T015 [US1] Write failing tests then implement apps/web/src/geo/useFlyover.ts: returns the text only when `phase === 'in-flight'`, `flight.altitudeM > 0` and places are loaded; memoised on the position rounded to 0.01° (apps/web/src/geo/useFlyover.test.ts)
- [ ] T016 [US1] Add the "Flying over" row (`data-testid="info-flyover"`) after "Next stop" and before "Arrives in" in apps/web/src/panels/InfoPanel.tsx, tests in apps/web/src/panels/InfoPanel.test.tsx (shown in flight, hidden at a stop, at a pit stop and while places are loading or failed)
- [ ] T017 [US1] e2e in apps/web/e2e/flyover.spec.ts: mid-flight instant over land shows a row matching the core's `flyoverText` for the state position; just after the next arrival the row is gone; the text-only view is out of reach in e2e (covered by the unit test since `StatusView` reuses `InfoPanel`)
- [ ] T017a Independent review of the US1 diff (max 3 rounds)

---

## Phase 4: User Story 2 - See the big picture from high above (P2)

**Goal**: tiered continent, ocean, sea, region, lake and river names on the globe and the 2D map.

**Independent test**: zoom 3 names continents/oceans only; zoom 5.5 names seas/regions; same in
2D.

- [ ] T018 [P] [US2] Write failing tests in apps/web/src/map/placeLayers.test.ts for the feature builders (`placeLabelFeatures`: one point per area with a label, properties `name`, `kind`, `rank`; countries excluded; `riverFeatures`; `landmarkFeatures`) and the layer specs (ids, sources, filters, minzoom/maxzoom per contracts/ui-and-data.md, `text-allow-overlap` false, italic font for ocean/sea/region/river, order landmark < river < region < continent < ocean, inserted right after `city-label`)
- [ ] T019 [US2] Implement apps/web/src/map/placeLayers.ts (`addPlaceLayers(map, data, basemap)` adds sources, images and layers once; paint per basemap per research R7)
- [ ] T020 [US2] Extend apps/web/src/map/basemap.ts so `basemapPlan` includes the `geo-*` paint for night and satellite and `applyBasemap` skips layers the map does not have (`getLayer`), tests in apps/web/src/map/basemap.test.ts
- [ ] T021 [US2] Wire into apps/web/src/map/MapView.tsx: add the place layers when the style is loaded and places are ready (also after a view switch or WebGL context restore re-creates the map), and expose `window.__SANTA_GEO__` (`layers`, `rendered()`, `landmarkPoint(id)`) next to the other debug globals (type in apps/web/src/app/ticker.ts)
- [ ] T022 [US2] e2e in apps/web/e2e/flyover.spec.ts: globe at a far zoom (≤ 3.5, follow off) renders at least 2 continent/ocean names and no region/landmark names; at zoom 5.5 renders sea/region names and no continent names; the same two checks in the 2D view
- [ ] T022a Independent review of the US2 diff (max 3 rounds)

---

## Phase 5: User Story 3 - Spot famous landmarks (P3)

**Goal**: landmark icons with names and a fact card.

**Independent test**: zoom 5.5 over Egypt shows the Pyramids; tapping opens the card; Escape
closes it; follow stays on.

- [ ] T023 [P] [US3] Draw the two landmark icons (natural: mountain, built: star) on a canvas in apps/web/src/map/landmarkIcons.ts like giftIcons.ts, registered by `addPlaceLayers` as `geo-landmark-natural` / `geo-landmark-built`, test in apps/web/src/map/landmarkIcons.test.ts
- [ ] T024 [US3] Write failing tests then implement apps/web/src/panels/LandmarkCard.tsx (`role="dialog"`, `aria-label="Landmark: <name>"`, name, country, fact, close button focused on open, Escape closes unless a modal dialog is open), styled like `.stop-details`; render it next to `StopDetails` in apps/web/src/app/Main.tsx (tests in apps/web/src/panels/LandmarkCard.test.tsx)
- [ ] T025 [US3] Landmark click and cursor in apps/web/src/map/MapView.tsx: click on `geo-landmark` selects the landmark unless a journey feature (stops, gifts, refreshment stands, Santa) is under the pointer; a map click elsewhere clears the selection; no camera call, follow untouched
- [ ] T026 [US3] e2e in apps/web/e2e/flyover.spec.ts: zoom 5.5 over Giza, Pyramids rendered, click its point, card shows country and fact, follow state unchanged, Escape closes it
- [ ] T026a Independent review of the US3 diff (max 3 rounds)

---

## Phase 6: Polish

- [ ] T027 [P] README note (features list) and About credit check (Natural Earth already credited; mention places) in README.md and apps/web/src/panels/About.tsx if needed
- [ ] T028 Run the merge gates locally: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit --audit-level=critical`, `docker compose up -d --build` then the full e2e suite alone, the Cloudflare Workers check (`pnpm cf:dev` + contract e2e)
- [ ] T028a Measure SC-005 with `pnpm --filter @santa/web perf` on `main` and on the branch (2D and 3D scenarios, 3 runs each) and record the medians in specs/020-flyover-geography/results.md; confirm with the network log that `places.*.json` is requested after the map is shown (SC-006)
- [ ] T029 Visual check with screenshots at far, middle and close zoom on night and satellite maps, both views (scratch spec deleted before commit)

---

## Dependencies

- Phase 1 → Phase 2 → US1, US2, US3.
- US1 needs T003, T008, T010, T011. US2 needs T008, T011. US3 needs US2's `addPlaceLayers`
  (T019) and T010.
- e2e tasks (T017, T022, T026) share apps/web/e2e/flyover.spec.ts: run sequentially.

## Parallel examples

- Phase 2: T002, T004, T006 in parallel.
- US1 T012 with US2 T018 (different packages).

## Implementation strategy

MVP is US1 (the readout), which already answers "what am I flying over" in every view. US2 adds
the far-out names, US3 the landmarks. Commit per task group with Conventional Commit messages.
