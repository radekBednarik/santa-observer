# Research: Floating Home (014)

All unknowns were resolved from the existing code (specs/003, 011, 012) and the interview.

## R1 – Where the home is drawn: a second frame, not a second layer

- **Decision**: Draw the home inside the existing sleigh custom layer (`sleighLayer.ts`) with its
  own scene and its own model matrix (the **home frame**). The home frame is the same
  `globeModelMatrix` / `mercatorModelMatrix` the flying team gets at the home point with the
  **departure heading**: its origin is the team's flight pose at the departure instant (home point,
  hover altitude, facing the first leg). Everything at home (island, buildings, parked team, the
  roll-out and landing) is laid out in this frame, in team units (1 = team length).
- **Rationale**: one WebGL renderer and one depth buffer; the team and home share the per-frame
  size (`sizePx`), so the parked team always fits (FR-010); at progress 1 of the roll-out the team
  pose in the home frame is the identity, which *is* the flight pose (FR-004 continuity, SC-002).
- **Alternatives**: a separate MapLibre custom layer (second three.js renderer on the same
  context, doubled state resets, harder depth sharing); a fixed geographic size (rejected in the
  interview).

## R2 – Island placement

- **Decision**: Island centre at `z = -ISLAND_RADIUS` (behind the home point along the departure
  heading), top surface at `y = ISLAND_TOP` above the flight pose (≈ 0.55 team units); the home
  point sits at the island's front edge, so the team lifts off over the edge and glides down to its
  flight pose. Buildings stand on the back half, the yard (where the team lines up) on the front
  half.
- **Rationale**: the flight pose at departure is fixed by the journey (home point, hover height);
  an island centred on the home point would put the team inside the rock. Clarification recorded in
  spec.

## R3 – Time-driven home phase

- **Decision**: a pure `homePhase(nowUtc, departureUtc, returnUtc, reduced)` returns
  `parked | leaving(p) | away | landing(p)` with `ROLL_OUT_MS = 12_000`. `nowUtc` is the journey
  instant the layer already reads (`getNowUtc`); departure and return come from `JourneyState`.
  Reduced motion maps leaving → parked and landing → parked.
- **Rationale**: Constitution I (pure function of instant); preview, reload and tab return show the
  matching point (FR-006). `[dep - 12 s, dep)` is `pre-departure`, `[ret, ret + 12 s)` is
  `returned`, so `state.position` is the home point in both windows.

## R4 – Choreography as pure data

- **Decision**: `choreography(kind, p, layout, returnYawRad)` returns plain numbers: carrier pose
  (position + yaw of the whole team in the home frame), each reindeer's and the sleigh's offset
  pose relative to the carrier, door openness (0..1) and a `walking` flag. Leaving phases:
  doors open 0–0.12; reindeer walk 0.12–0.5 (staggered, Rudolph last so he leads); sleigh rolls
  0.3–0.55; team waits 0.55–0.62; lift and glide 0.62–1 (eased, carrier yard pose → identity);
  doors close 0.8–1. Landing mirrors it without flying backwards: from the
  flight pose facing the return heading (`returnYawRad`) the team turns to face the buildings
  while gliding up onto the yard (0–0.38), the doors open, the sleigh (0.45–0.7) and reindeer
  (0.5–0.88) walk in head first and turn round in the garage and stalls, the doors close
  (0.88–1). Part paths are worked out in the home frame, so the carrier's facing does not matter
  once everyone is parked.
- **Rationale**: the continuity and monotonic properties are unit-testable without WebGL
  (Constitution III); the three.js code only copies numbers onto objects.
- **Heading convention**: model space is +Z forward, +X left, +Y up; a heading turned clockwise by
  Δ (degrees) is a yaw of `-Δ` (radians) about +Y.

## R5 – Ježíšek's stable

- **Decision**: same frame and phase logic; a separate layout (`stable` kind): soft cloud island,
  small open-fronted wooden stable with a thatched roof at the back, Star of Bethlehem above (unlit
  additive sprite-like sphere + 4-point star geometry), lantern glow (additive sphere at the
  front). Parked: the whole figure (child on cloud) inside the stable front; the angel groups
  (`angel-left`, `angel-right`, already named in `jezisekModel.ts`) move to rest offsets (roof
  ridge, yard) with wings folded. Leaving: angels return to flight offsets 0.1–0.5, the group rises
  0.5–0.65 and glides 0.65–1.
- **Rationale**: reuses the built figure; respectful, gentle movement (specs/012 tone).

## R6 – Building the home in three.js

- **Decision**: built from primitives like `sleighModel.ts` (Box, Cone, Cylinder, Lathe for the
  rocky underside, Sphere puffs for smoke and clouds), static parts merged per material with
  `mergeGeometries` to keep draw calls low (< 40 for Santa's home). Windows and tree bulbs use
  emissive/unlit materials; smoke is 6 pooled puffs; tree bulbs one `InstancedMesh`; elves are 3
  tiny built groups. Self-glow like the team so it reads on the night globe. No downloaded assets
  (FR-016), no new dependency.
- **Idle reindeer**: gallop clip frozen at `t = 0` (as under low quality) plus a small per-deer yaw
  sway and a slight body pitch as the "nod", each with its own phase. (Not a `Head` bone rotation:
  the gallop clip sets the bones each frame and would overwrite or accumulate it.) Walking: gallop clip at 40 %
  speed.

## R7 – Ambient animation as pure functions

- **Decision**: `homeAnimation.ts` exports `smokePuff(tS, i)`, `bulbGlow(tS, i)`, `elfPose(tS, i)`
  and `idleSway(tS, i)`; each returns a still value when `still` (reduced motion or low quality,
  FR-011/012). Real time drives them (like the gallop), journey time drives the choreography.

## R8 – 2D home picture

- **Decision**: a `home` GeoJSON source and a `home` symbol layer just below `santa` with two SVG
  pictures (`icons/home.svg`, `icons/stable.svg`) loaded like the sleigh. Its point is the chosen
  bringer's home (`bringerRoute(route, bringer).home`, latitude clamped as `santaFeature` does).
  Visible exactly when the flat sleigh picture is visible (`santaIconVisible`): in 3D the drawn
  home replaces it.
- **Rationale**: the same pattern as the sleigh icon; 2D parity (Constitution II) without
  animation (clarified).

## R9 – Home frame inputs

- **Decision**: a pure `homeFrame(route, state)` (web app) returns `{ lng, lat, headingDeg }` =
  position and heading of `getJourneyState(route, seasonYear(dep), dep - 1)`; memoised per
  (bringer route, departureUtc) in `MapView` and passed to the layer as `getHome()`. The return yaw
  comes from `state.headingDeg` while `returned`.

## R10 – Observability for tests

- **Decision**: `SleighFrameInfo.home = { shown, bringer, kind, progress, carrier }` →
  `window.__SANTA_HOME__` and `data-home` / `data-home-phase` on the map element; e2e reads them
  with a frozen clock as `sleigh-model.spec.ts` does.

## R11 – Following at the North Pole (found during implementation; superseded by R12)

- **Finding**: MapLibre's globe camera clamps its centre latitude near 85° N, and the globe's
  scale there grows as 1 / cos(latitude). At the follow close-up (zoom 4) the pole was about
  1,300 px off-centre: the home (and, before this feature, the hovering team) was off-screen.
- **Decision**: `poleZoomCap(lat)` in `follow.ts`: while following on the globe a target beyond the
  centre limit, the zoom is capped so the target stays within 180 px of the centre (≈ zoom 1.14
  at the pole); the follow close-up uses the same cap. Elsewhere nothing changes.
- **Alternatives**: moving the home off the pole (wrong place); a higher close-up with the home off
  screen (fails the spec's edge case).

## R12 – Zooming in to the home (user feedback after the first merge; size superseded by R13)

- **Problem**: the R11 zoom cap snapped the zoom back after every scroll at the pole, and the home
  was sized like the team (capped at a fifth of the screen), so the elves stayed tiny.
- **Camera**: `poleConstrain` replaces MapLibre's globe constrain (`map.setTransformConstrain`,
  3D only). It keeps MapLibre's zoom limits (the lowest zoom raised by 1 / cos(latitude)) but lets
  the centre reach the pole; past the mercator edge the zoom stops at 10, before the globe turns
  flat. `poleZoomCap` is removed.
- **Size**: `homeSizePx` = the team's size, or `48 · 2^(zoom − 4.6)` when larger, capped at 0.36 of
  the shorter screen side (≈ 1.8× the team's cap). MapLibre's raw zoom already carries the planet
  scale (the same globe size is zoom 4 at the pole and 7.3 at Bethlehem), so no latitude
  correction. A higher cap pulled the near part of the raised island into the camera.
- **Team at home**: drawn in the home frame at the home's size; through the glide the carrier
  scales to `teamSize / homeSize` and sinks by `ALTITUDE · (scale − 1)`, which is exactly the
  flight pose at departure (choreography `flight` blend 0 → 1).
- **Follow**: at home on the globe the camera looks at a point behind the team (1.6 team lengths
  for Santa, 1.0 for Ježíšek, blending to the team through the glide) because the island is raised
  and tilted views show raised things higher up; once per home (key = gift-bringer) it turns to
  the bearing that shows the home's front. Ježíšek rests just inside the open front and the
  stable's walls are higher, so the eave does not hide him from the follow tilt.

## R13 – A map-sized home (second user feedback)

- **Problem**: with R12's screen-based size the home stayed at least as big as the team: about
  100 px even with half the globe in view, and Ježíšek's stable covered all of Israel in a
  one-country view.
- **Decision**: one team length at home is **20 km** on the ground (`HOME_UNIT_KM`), so the
  home grows and shrinks exactly with the map: Santa's island is about 56 km across, Ježíšek's
  cloud about 40 km (≈ 100 px in a one-country view). Clamped to at least 12 px per team length
  (a ≈ 30 px marker when zoomed far out) and at most 0.36 of the shorter screen side (the camera
  stays out of the house). The same globe view gives the same size at the pole and in
  Bethlehem.
- **Team**: the parked team is drawn at the home's size (it may now be smaller than the flying
  team) and turns into its own size through the glide, as in R12.
- **Follow aim**: the "look behind the team" offset fades out as the home gets small on screen
  (full from 120 px per team length, none below 30 px). With the screen-based size it swung a
  zoomed-out view thousands of kilometres away.
- **Alternatives**: no minimum (the home vanishes when zoomed out); the earlier small size with a
  tap-to-enlarge close-up (more UI, and the elves would never be seen in place). The user chose
  the map-sized home with a small minimum for both homes.
