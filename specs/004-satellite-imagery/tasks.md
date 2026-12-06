# Tasks: Satellite Imagery Basemap

**Input**: Design documents from `specs/004-satellite-imagery/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/config-and-ui.md,
quickstart.md

**Tests**: Required by the constitution (Principle III) for critical paths: preference and
config parsing, store view-switching state, error classification. Styling and wiring are not
unit-tested; one e2e spec covers the user flows.

**Per-task loop (constitution)**: failing test first where listed, then lint/typecheck/tests,
then an independent reviewer sub-agent on the task diff (max 3 rounds).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

No setup: no new dependency or package (plan.md Technical Context).

## Phase 2: Foundational (blocking prerequisites)

- [X] T001 [P] Write failing tests, then add `export type Basemap = 'night' | 'satellite'` and
      field `basemap` to `ViewPreferences` (default `'night'`; "any other or missing value →
      `night`"; serialization always writes `basemap`) in
      `packages/santa-core/src/prefs/prefs.ts` and `prefs.test.ts`; export `Basemap` from
      `packages/santa-core/src/index.ts`
- [X] T002 [P] Write failing tests, then extend `AppConfig`/`DEFAULT_CONFIG`/`loadConfig` with
      `imageryUrl` (non-empty string, default EOX s2cloudless-2024 3857 template),
      `imageryAttribution` (non-empty string, default
      `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)`)
      and `imageryMaxZoom` ("integer 0-22 (number or numeric string)", default `14`), each
      falling back field by field, in `apps/web/src/services/config.ts` and `config.test.ts`
- [X] T003 Add the satellite raster source (`SATELLITE_SOURCE = 'satellite'`, `tiles:
      [imageryUrl]`, `tileSize: 256`, `maxzoom: imageryMaxZoom`, `attribution:
      imageryAttribution`) and raster layer (`SATELLITE_LAYER`, `visibility: 'none'`) right
      after the `land` background in `apps/web/src/map/style.ts`; extend `style.test.ts`
      (still validates; layer order land → satellite → water; source fields from config)
      (depends on T002)

**Checkpoint**: preferences, config and style carry the basemap; nothing visible changes yet.

## Phase 3: User Story 1 - Visitor switches the globe to satellite imagery (P1) 🎯 MVP

**Goal**: one click switches the map surface between night map and satellite imagery, with
borders and labels on top, nothing else changing.

**Independent test**: 3D globe → Satellite: `data-basemap="satellite"`, imagery tiles requested,
Santa/route/stops/follow unchanged; Night map → back to night.

- [X] T004 [P] [US1] Write failing tests, then add `basemap` state (initial `'night'`) and
      `setBasemap(basemap)` that changes nothing else (view, follow, selection, panels, mode) in
      `apps/web/src/app/store.ts` and `store.test.ts` (depends on T001)
- [X] T005 [P] [US1] Create `apps/web/src/map/basemap.ts` with pure `basemapPlan(basemap)`
      (layout visibility + paint per layer id: satellite on and `water`/`park` off in
      satellite; light borders `#f2f6ff` opacity 0.7 and darker, wider label halos in
      satellite; night values equal the style's own) and `applyBasemap(map, basemap)`; tests in
      `basemap.test.ts` that night values match `buildStyle` and satellite hides water/park and
      shows the satellite layer, and applying several basemaps in a row leaves the last one's
      values (depends on T003)
- [X] T006 [P] [US1] Create `apps/web/src/panels/BasemapToggle.tsx` (group `aria-label="Basemap"`,
      buttons "Night map" `data-testid="basemap-night"` and "Satellite"
      `data-testid="basemap-satellite"` with `aria-pressed`, calling `setBasemap`) and
      `BasemapToggle.test.tsx` (depends on T004)
- [X] T007 [US1] In `apps/web/src/map/MapView.tsx` apply the store's basemap with
      `applyBasemap` once the style is ready and on every change; mirror it as `data-basemap` on
      the map container (depends on T004, T005)
- [X] T008 [US1] Mount `<BasemapToggle />` with the map controls in `apps/web/src/app/Main.tsx`
      (not in the status view, FR-014) and position it in `apps/web/src/styles/app.css`
      (desktop: right above `.view-toggle`; small screens: right below it at top-left), with no
      overlap with existing panels (depends on T006)
- [X] T009 [US1] Serve the imagery fields from config.json: render `imageryUrl`,
      `imageryAttribution`, `imageryMaxZoom` (JSON number) in
      `docker/nginx/default.conf.template`; add `IMAGERY_URL`, `IMAGERY_ATTRIBUTION`,
      `IMAGERY_MAX_ZOOM` to the entrypoint's substituted and checked variables and refuse a
      non-integer or out-of-range (0-22) max zoom in `docker/nginx/entrypoint.sh`; add defaults
      to `docker/web/Dockerfile` and `compose.yaml`; add `https://tiles.maps.eox.at` to the
      `MAP_CONNECT_SRC` default in both; serve the same fields from the dev plugin in
      `apps/web/vite.config.ts`
- [X] T010 [US1] E2E: stub `https://tiles.maps.eox.at/**` with a tiny valid JPEG and add the
      imagery fields to the stubbed config in `apps/web/e2e/fixtures.ts`; update the expected
      keys in `apps/web/e2e/http-contract.spec.ts` (and assert the CSP lists the EOX origin);
      create `apps/web/e2e/basemap.spec.ts`: in 3D, Satellite → `data-basemap="satellite"`,
      `aria-pressed`, imagery tile requested, EOX credit in the attribution, Santa state and
      follow unchanged; Night map → `night` and the EOX credit gone (FR-010) (depends on T007-T009)

**Checkpoint**: MVP: satellite imagery in the globe (and, through the shared map, in 2D).

## Phase 4: User Story 2 - Same choice in 2D, remembered next visit (P2)

**Goal**: choice kept across view switches and reloads; night for first-time visitors.

**Independent test**: Satellite → 2D → 3D → reload: still satellite; fresh profile: night.

- [X] T011 [US2] Write failing tests, then restore `basemap` from preferences in `ready()` and
      persist it in `persist()` / `setBasemap` in `apps/web/src/app/store.ts` and
      `store.test.ts` (storage failures ignored, FR-008) (depends on T004)
- [X] T012 [US2] Extend `apps/web/e2e/basemap.spec.ts`: satellite kept when switching to 2D and
      back, kept after reload; a first visit (storage cleared) starts on night (depends on T010, T011)

## Phase 5: User Story 3 - Graceful behaviour when imagery cannot load (P3)

**Goal**: imagery failure keeps the journey visible and shows one notice per visit.

**Independent test**: abort EOX requests, choose Satellite: one imagery notice, Santa shown.

- [X] T013 [US3] Write failing tests, then add `classifyMapError(event)` (`'imagery'` when
      `event.sourceId === SATELLITE_SOURCE`, else `'map'`) and per-kind once-only notification
      to `bindMapErrorNotice` in `apps/web/src/map/mapErrors.ts` and `mapErrors.test.ts`
      (depends on T003)
- [X] T014 [US3] Add `IMAGERY_NOTICE` (id `imagery`, text from contracts/config-and-ui.md) to
      `apps/web/src/app/notices.ts`; expose `imageryFailed` from
      `apps/web/src/map/useMaplibre.ts`; push the notice once from
      `apps/web/src/map/MapView.tsx` (depends on T013)
- [X] T015 [US3] Extend `apps/web/e2e/basemap.spec.ts`: with EOX requests aborted, choosing
      Satellite shows exactly one imagery notice and Santa stays shown; the generic map notice
      is not shown (depends on T010, T014)

## Phase 6: Polish & Cross-Cutting

- [X] T016 [P] Document the basemap switch, the imagery source, its licence/attribution and the
      `IMAGERY_*` / `MAP_CONNECT_SRC` settings in `README.md`; credit the imagery in
      `apps/web/src/panels/About.tsx` if it lists data sources
- [X] T017 Run `pnpm format:check && pnpm verify && pnpm build`, the composed stack
      (`docker compose up -d --build --wait`) and `pnpm e2e`; run quickstart manual steps 2-8
      with real imagery where the environment allows (incl. route/stops legible over imagery,
      FR-006; imagery fill within 3 s, SC-002; smooth animation, SC-006); record results

## Dependencies & Execution Order

- Foundational: T001, T002 in parallel; T003 after T002.
- US1: T004 (after T001), T005 (after T003) in parallel; T006 after T004; T007 after T004+T005;
  T008 after T006; T009 independent of the client tasks; T010 after T007-T009.
- US2: T011 after T004; T012 after T010+T011.
- US3: T013 after T003; T014 after T013; T015 after T010+T014.
- Polish after the stories.

## Parallel Example: User Story 1

```text
T004 store basemap state   |  T005 basemap plan   |  T009 nginx/compose config
```

## Implementation Strategy

MVP = Phases 2-3 (US1). US2 adds persistence (small store change), US3 adds failure handling.
Each phase ends with lint, typecheck, unit tests and a commit.

## Implementation Notes (2026-12-06)

- T004 also persists `basemap` (needed for `ViewPreferences` to type-check), so T011 only added
  the restore in `ready()` and its tests.
- T008 layout finding: on 360 px portrait phones the second control row (My location, About) is
  full, so the basemap switch takes a third row on the left (top 6.25rem); landscape phones use
  the free second row. Desktop stacks it above the view toggle.
- T010 finding: the "first visit" e2e check opened a new browser context, which bypassed the
  fixture's tile stubs (network, flaky); it now clears storage and reloads in the stubbed page.
- T017 results: `pnpm format:check`, `pnpm verify` (540 unit tests, critical audit clean) and
  `pnpm build` pass; composed stack healthy; `pnpm e2e` 57/57 (Chromium). Served config.json
  carries the three imagery fields and the CSP lists exactly `tiles.openfreemap.org` and
  `tiles.maps.eox.at` (FR-015). Real-imagery run (E2E_REAL_TILES=1): satellite imagery fills
  the globe and the 2D map, borders/labels and route/stops legible, attribution lists EOX and
  OpenFreeMap, no notices. Not measured here: SC-002 (3 s fill on broadband) and SC-006 (fps on a
  phone): need a real device and network; left to the quickstart manual run.
- Independent review (round 1): no blockers. Fixed: desktop/tablet notices moved up to
  `bottom: 12rem` so they never cover the basemap switch (e2e check at 768 px); portrait stop
  details start below the switch (`top: 9.25rem`, e2e check at 360x740); the entrypoint warns
  when `MAP_CONNECT_SRC` lacks the imagery origin (README upgrade note). **Accepted deviation**
  (FR-002 "one tap"): on landscape phones (≤ 500 px tall) the open stop card, and on all phones
  the open My location popover, cover the switch until closed; moving them down would leave too
  little room on short screens.
- Review round 2: the 12rem notice offset now applies only to tablets 601 px-60rem wide (where
  the centred notice reaches the right-hand stack); wider short windows keep 9.5rem so notices
  stay off the info panel during a preview (e2e check at 1024x600). Portrait stop details got a
  `max(8rem, …)` height floor for landscape phones under 601 px wide. The entrypoint origin check
  is case-insensitive and skipped for an empty `IMAGERY_URL`.

## Phase 7: Convergence

- [X] T018 Turn off the satellite tile fade-in (`raster-fade-duration: 0`) in low quality (reduced motion or slow device) and keep the default otherwise, applied from `apps/web/src/map/MapView.tsx` with a pure helper in `apps/web/src/map/basemap.ts` (+ test) per Spec Edge Cases "Low-quality mode" (partial)

## Follow-ups (open after review round 3; constitution: max 3 rounds)

- **FU-1 (should-fix, layout)**: on windows 601 px-60rem wide and about 501-650 px tall (e.g.
  800x600) during a preview, the raised notices (`bottom: 12rem`) can cover the lower part of the
  info panel. Suggested: in that range keep `bottom: 9.5rem` and anchor notices beside the
  right-hand control stack (`left: 1rem; right: ~15rem; width: auto; transform: none`), with an
  e2e overlap check at 800x600 with the preview banner.
- **FU-2 (should-fix, layout)**: just above 60rem (about 961-970 px wide) the centred notice at
  `bottom: 9.5rem` has little or no horizontal clearance from the content-sized basemap pill, so
  with wide system fonts it can graze the left edge of "Night map". Suggested: the same
  side-anchored layout, or a ~64rem breakpoint, plus an e2e overlap check at 961 px.
- **FU-3 (nit, test)**: in `apps/web/e2e/basemap.spec.ts`, wait for `notice-imagery` to be
  visible before measuring it in the 1024x600 check.

