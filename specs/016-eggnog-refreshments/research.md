# Research: Eggnog Refreshments (016)

All Technical Context items were resolvable from the codebase; no open NEEDS CLARIFICATION.

## R1 – Where the refreshment data lives

- **Decision**: an optional `refreshments` array in the existing route data (`packages/route-data/data/route.json`),
  validated by `RouteSchema` (schema version stays 2, field optional, `routeVersion` bumped to `2026.3`).
  Cross-field rules in `parse.ts`.
- **Rationale**: Constitution I says route data is versioned, schema-validated data. Keeping it in the
  route file means `bringerRoute` (Ježíšek) inherits it by the object spread it already does, and every
  route-based function sees it without new loading code. Optional keeps the many existing test fixtures
  valid (an absent list means no refreshments).
- **Alternatives**: a separate `refreshments.json` (second fetch, second version to keep in sync);
  schema version 3 (churns every fixture and the literal-2 checks for no gain).

## R2 – How a refreshment is described

- **Decision**: `{ id, kind: 'pit-stop' | 'air-drop', leg, at, durationSeconds, names?, country?, countryCode? }`.
  `leg` is the leg index `k` (the leg that flies into stop `k`), limited to `1..stops.length-1` (between
  two delivery stops). `at` is the fraction of the leg's path (0..1) where the refreshment starts.
  `names = { santa, jezisek }` and country fields only on pit stops.
- **Rationale**: a path fraction works for both kinds. For a pit stop it is the stand's place; for an
  air drop the flight is unchanged, so the path fraction equals the leg-time fraction at which it starts.
  Times are derived (as every other time is) so Ježíšek's 6 h shift and any season year need no extra
  data. At most one refreshment per leg keeps the timing maths simple.
- **Alternatives**: absolute UTC offsets (would duplicate the arrival maths and break with the
  Ježíšek shift); lat/lon for stands (would have to be re-projected onto the path, risking a stand off
  the path, FR-006).

## R3 – Timing of a leg with a pit stop (FR-006, FR-007, FR-009)

- **Decision**: for a leg with flight time `F` and a pit stop of duration `D` at path fraction `f`, the
  gift-bringer flies the path in `F - D` at an even speed. Path fraction at leg time `t`:
  `t < f(F-D)` gives `t/(F-D)`; while `t < f(F-D) + D` he is parked at `f`; after that `(t-D)/(F-D)`.
  An air drop leaves the leg untouched; it starts at `t = at·F`.
  The per-leg land-seconds used for in-flight gift dropping use `F - D` (parked time drops no gifts), so
  the in-flight gift share still reaches exactly its total at the end (SC-005).
  `getJourneyState` gains a `refreshment` field (R4); `phase` stays `'in-flight'` during a pit stop
  (bells keep their in-flight behaviour; the sleigh is parked only visually), `bankDeg` is 0 and the
  heading is the path heading at `f`.
- **Rationale**: one pure function keeps both views in step (Constitution I/II); arrival times are
  untouched because only the inside of the leg changes (SC-001). FR-003 (flight after removing the stop
  ≥ half the leg) bounds the speed-up to at most 2×.
- **Alternatives**: a new journey phase `'refreshing'` (every consumer of `phase` – bells, info panel,
  follow, model – would need a new branch for no visible gain).

## R4 – Refreshment state shape

- **Decision**: `JourneyState.refreshment: RefreshmentState` with
  `current: { index, kind, phase, phaseProgress, startUtc, endUtc } | null`, `nextIndex`, `nextStartUtc`,
  `mugs` (refreshments whose drink phase has ended). A separate pure `refreshmentTimes(route, year)`
  (memoised like the timeline) gives every refreshment's start/end UTC, also used by the 2D used/unused
  stand state and the details card.
  Phases: pit stop `landing 20 s / drinking 140 s / take-off 20 s`; air drop
  `fly-in 25 / lower 15 / drinking 40 / raise 15 / fly-away 25` (clarification 2026-12-10). Phase
  lengths are fixed constants; `durationSeconds` in data must equal the kind's total (validated).
- **Rationale**: the store snapshot, the debug state and the views already receive `JourneyState`, so
  everything gets the refreshment for free and identically.

## R5 – Generating the refreshments (FR-002, FR-003)

- **Decision**: a new script `packages/route-data/scripts/refreshments.ts` (`pnpm --filter
  @santa/route-data refreshments`) with the selection logic in a pure, unit-tested module
  (`scripts/refreshmentPlan.ts`). Algorithm: targets every 2 h after departure while the target is before
  the start of the last leg; for each target take the candidate whose start time is closest, among
  legs `1..n-1`, at least 1 h after the previous pick: pit-stop candidates are legs with `F ≥ 360 s`
  and a land span at least 2 % long (the stand goes at the middle of the longest land span); air-drop
  candidates are water windows of 120 s plus a 10 % margin found by scanning the leg's land spans.
  Ties prefer the kind that keeps both kinds present. Stand country from the nearest GeoNames
  `cities1000` place (already cached for `enrich.ts`) to the stand point; names from a fixed list of
  elf names and angel names, assigned in order. Idempotent; output written into route.json.
- **Rationale**: the route's existing `landSpans` already tell land from water at 1 km resolution, so
  no new geodata download is needed. The data survey (14 legs of ≥ 6 min with long land spans spread
  over the night, many water legs) shows 11 to 12 refreshments with both kinds is reachable.
- **Alternatives**: computing at runtime (violates "fixed data" decision; heavier client); hand-picking
  (not repeatable when the route changes).

## R6 – 3D stands and helpers

- **Decision**: procedural three.js models in new modules `map/model/standModel.ts` (hut, awning,
  mug sign with steam puffs, elf or angel figure; `setUsed(bool)` dims and hides the steam) and
  `map/model/helperModel.ts` (biplane with spinning propeller, elf pilot, rope and basket; or two
  angels holding the basket's handles – reusing the angel builder of `jezisekModel.ts`). A drink mug
  mesh is added to the sleigh and to Ježíšek's figure, shown while drinking. All drawn by the existing
  `sleighLayer`: helpers and mug are children of the team's scene (so they share its model-to-clip
  matrix and lighting), stands are a separate `standScene` drawn once per visible stand with
  `clipAt(stand)` at the team's size and the leg heading. The pose of the helper is a pure function
  `helperPose(phase, progress)` (`map/model/refreshmentPose.ts`, unit-tested) returning offsets in team
  lengths; the pit-stop altitude drop is `pitStopLift(phase, progress)` applied to the carrier.
- **Rationale**: follows the home (specs/014) pattern of a second scene with its own lights; the team
  matrix already handles globe/mercator blending and horizon culling. No asset files to license.
- **Low quality**: no steam puffs, no propeller spin, no wing flaps; models still drawn (FR-027).

## R7 – 2D view

- **Decision**: new GeoJSON source `refreshment-stands` with a symbol layer (canvas-drawn mug icon in
  two variants, fresh and used; feature-state free so updates are cheap: the collection is rebuilt only
  when the used count changes). A `refreshment-overlay` source with the helper symbol (plane or angels picture;
  its `-rope` variant draws the dashed rope and basket down to the image's anchored bottom edge, so
  the rope always ends at the marker at any zoom) and the drinking badge, fed each frame from pure
  builders. The helper's fly-in and fly-away are a screen offset (`icon-offset`) and fade. A `drinking-badge` symbol layer on the Santa source, visible when the state says drinking.
  Clicking a stand opens a stand details card like `StopDetails`.
  Stand markers are shown in both views (the 3D hut stands beside the marker, the marker is what is
  clicked).
- **Rationale**: same layer patterns as stops, home and gift pops in `layers.ts`; icons made with
  canvas like `giftIcons.ts` (no assets).

## R8 – Automatic camera zoom (FR-021–FR-023)

- **Decision**: globe follow only (the interview did not choose "also 2D"; in 2D any camera input
  already ends following). In `follow.ts`, a small pure helper `refreshmentZoom` (in
  `map/refreshmentZoom.ts`) decides per frame: on a refreshment start with ≥ 15 s left, not reduced
  motion, following on the globe: remember the zoom, target `min(zoom + 2, maxZoom)`, step towards it
  at 1 zoom level per second (about 2 s); at the end step back to the remembered zoom. Any user camera
  input (the existing `onUserInput` path) cancels it and forgets the remembered zoom. Pitch is not
  changed by the auto zoom, so nothing needs restoring.
- **Rationale**: per-frame `jumpTo` stepping is how the chase bearing and compass reset already work
  (an `easeTo` would be cut by the next frame's `jumpTo`).

## R9 – Sounds (FR-024, FR-025)

- **Decision**: `audio/refreshmentSounds.ts`: a pure cue planner `refreshmentCues(prev, next, jumped)`
  (drone on/off, sip now) and a Web Audio synthesiser using the bell player's `AudioContext`
  (exposed by a new `context()` accessor) – the drone is two detuned sawtooth oscillators through a
  low-pass filter with an amplitude wobble (propeller); the sip is filtered noise bursts. Gated by the
  same `shouldPlay` policy and the camera-distance gain. A jump (clock moved more than 2 s between
  frames, or a route/bringer switch) suppresses the sip and only starts the drone if still in the air
  drop. Ježíšek's air drop has no drone.
- **Rationale**: no recorded files (no licensing), unlock and visibility handling reused.

## R10 – Texts

- **Decision**: extend `BRINGER_TEXT` with `drink` ("eggnog" / "hot cocoa"), `drinkCapital`,
  `helper` ("an elf pilot" / "two angels"). Info panel rows: "Refreshing" headline override and a
  "Next refreshment" row (`Pit stop at <name>, <country>` or `Air drop`, countdown), "Mugs of
  eggnog/cocoa" row. Summary adds the total.

## R11 – Test strategy (Constitution III)

- TDD for: schema and cross-field validation; leg timing with a pit stop (arrivals unchanged,
  continuity at the stand, gifts total); refreshment state phases and mug count; Ježíšek shift; the
  generation planner; helper pose and pit-stop lift functions; zoom controller; sound cue planner;
  2D feature builders; info panel texts.
- Data test on the committed route: 10–12 refreshments, both kinds, gaps 1–3.5 h, pit stops on land,
  air drops on water, arrivals unchanged (SC-001, SC-002).
- One Playwright spec: fixed time inside a pit stop and inside an air drop, both views, reads
  `__SANTA_STATE__.refreshment` and the info panel; checks the 3D frame info reports the helper/stand.
  No timing-based checks.
