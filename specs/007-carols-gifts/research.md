# Research: Carols, a World-Sized Gift Count and Falling Gifts

All spec decisions were settled with the user (spec "Decisions", "Clarifications"). This file
records the technical choices that implement them.

## R1. World population figure

- **Decision**: `worldPopulation = { count: 8_300_000_000, source: "UN World Population Prospects
  2024, medium variant, mid-2026 (rounded)" }` stored in `route.json`.
- **Rationale**: WPP 2024 puts the world at about 8.16 billion in mid-2024 and 8.23 billion in
  mid-2025, growing by about 70 million a year, so mid-2026 is about 8.30 billion. The spec asks for
  "roughly equals". A rounded, cited figure is honest and stable. The figure is data (Constitution
  I), so it changes with a route regeneration, not code.
- **Alternatives**: live population-clock API (rejected by the user: network, privacy,
  determinism); growth formula to the exact Christmas instant (spurious precision).

## R2. Stop share and rounding

- **Decision**: `STOP_SHARE = 0.5`. The stop total `S = round(W × 0.5)` is split across stops in
  proportion to the current `gifts` values (20% of each city's population, so proportional to
  population) with the **largest-remainder** method, so `Σ stop.gifts = S` exactly. In-flight
  total `F = W − S`.
- **Rationale**: Exact sums (FR-002) without float drift; proportional to population (FR-003).
- **Alternatives**: independent `Math.round` per stop (sum is off by up to ±170); regenerate from
  GeoNames population (needs the full download and changes the stop set).

## R3. Over-land spans

- **Decision**: a new generator step `scripts/enrich.ts` (also called at the end of
  `generate.ts`) reads `data/route.json`, downloads Natural Earth `ne_10m_land.geojson` (public
  domain, ~10 MB, cached in `.cache/`), and for every leg (stop legs plus the flight home) samples
  the **real flown path** (`legGeometries` + `sampleLeg` from `@santa/core`, so the 006 departure
  arcs are included) every `min(1 km, leg/2000)`. Each sample gets a point-in-polygon test with a
  bounding-box prefilter (`@turf/boolean-point-in-polygon`, dev dependency of `route-data` only).
  Consecutive land samples merge into spans. Spans are stored as **fractions of the leg length**
  `[start, end]` rounded to 6 decimals. Spans shorter than 2 samples are dropped (noise).
- **Rationale**: Santa flies at constant speed along each leg (specs/006 R4), so a length fraction
  equals a flight-time fraction. Fractions are year-independent. 1 km sampling matches the spec
  assumption. The browser never loads coastline data.
- **Alternatives**: runtime land mask texture (heavy, browser-side, not pure); seconds instead of
  fractions (legs as short as 5 s need sub-second precision anyway, and seconds would tie data to
  the schedule).

## R4. Delivered count as a pure function

- **Decision**: the timeline cache in `journey/state.ts` gains `landSecondsPrefix[k]` (over-land
  seconds of legs `0..k-1`) and `totalLandSeconds`. At instant `t`:
  - before departure: 0. After return: `W`.
  - at a stop after `k` arrivals: `stopPrefix[k] + flight(landSecondsPrefix[k])`.
  - in flight on leg `k` at fraction `f`: `stopPrefix[k] + flight(landSecondsPrefix[k] +
    legSeconds × overlap([0, f], spans))`.
  - `flight(x) = x >= totalLandSeconds ? F : floor(F × x / totalLandSeconds)`.
  `JourneyState` gains `overLand: boolean` (in flight and `f` inside a span).
- **Rationale**: O(log n) per frame plus a scan over one leg's spans (few). It never decreases
  (floor of a non-decreasing value) and is exact at the end.
- **Alternatives**: interpolating the counter in the view (breaks parity and determinism).

## R5. Route schema version

- **Decision**: `schemaVersion: 2`, `routeVersion: "2026.2"`. New required fields
  `worldPopulation` and `landSpans` (array of length `stops.length + 1`, each a list of
  `[start, end]` pairs, `0 ≤ start < end ≤ 1`, sorted, not overlapping). Cross-field rules:
  `Σ gifts ≤ worldPopulation.count`; if `F > 0` the route must have some land time.
- **Rationale**: Strict schema (Constitution I). The route is bundled with the app, so there is
  no old client to keep compatible.

## R6. Carol playback

- **Decision**: Web Audio. A single `AudioContext` with an `HTMLAudioElement` (`preload="none"`)
  → `MediaElementAudioSourceNode` → `GainNode` → destination. Tracks play in order and loop the
  playlist. A failed track (`error` event) skips to the next one. If every track fails, the player
  goes quiet until reload. Gain changes use `setTargetAtTime(target, now, 0.15)` (FR-012).
  Muting ramps to 0 and then pauses the element. The context is created and resumed inside the
  first `pointerdown`/`keydown`/`touchend`/`click` handler (autoplay policy, FR-008). Those
  listeners stay until the context really runs (iOS only unlocks on `touchend`/`click`), and each
  gesture primes the element (play, then pause at zero gain). A refused `play()` waits for a
  gesture or 1 s before retrying. The hook disposes the player (closes the context) on unmount. On
  `visibilitychange` hidden: pause and suspend; visible: resume if it should play (FR-014).
- **Rationale**: iOS Safari ignores `HTMLMediaElement.volume`, so a `GainNode` is the only
  cross-browser volume control. A media element streams, so a 3 MB file is not fully decoded
  into memory. No library needed (Constitution IV, VI).
- **Alternatives**: Howler.js (extra dependency for a few lines); `decodeAudioData` buffers
  (tens of MB of PCM in memory).

## R7. Carol files

- **Decision**: 3 public-domain recordings by US military bands (US federal government works)
  from Wikimedia Commons, downloaded as Commons MP3 transcodes into `apps/web/src/audio/assets/`.
  Each is imported with `?url` (hashed, served from `/assets/` with immutable caching) and credited
  in `audio/credits.ts` (shown in About and checked against `CREDITS.md` by a test). Budget: 8 MB
  total (test-enforced). The final picks and licences are in `apps/web/src/audio/assets/CREDITS.md`.
- **Rationale**: MP3 plays in all target browsers. The recordings are public domain, not only the
  compositions (spec FR-007). Files load only when playback starts.

## R8. Volume from camera distance

- **Decision**: pure `cameraDistanceKm(view, santa)` in `apps/web/src/audio/volume.ts`, used for
  **both** views. MapLibre places the camera `D = 0.5 / tan(fov / 2) × H` pixels from the centre
  (default fov 36.87°). Here `H` is fixed at a reference viewport height of 900 px, so window size
  does not change loudness. It is converted to km by meters-per-pixel at the centre latitude and
  zoom (`2πR·cos(lat) / (512·2^zoom)`, the same scale MapLibre uses for mercator and, at the
  centre, for the globe). With pitch `p` and bearing `b`, the camera sits at height `D·cos p` and
  `D·sin p` behind the centre. Santa's offset from the centre uses local east/north km. The
  distance is the 3D distance.
  `gainForDistance(d) = clamp01((ln FAR − ln d) / (ln FAR − ln NEAR))²` with `NEAR = 1 600 km`,
  `FAR = 40 000 km`, scaled by `MAX_GAIN = 0.6`.
- **Tuning**: with a 900 px reference height, `D` is 1 350 px. Zoom 6 at the equator gives about
  1 650 km (full volume). Zoom 4 (the farthest globe follow zoom) gives about 6 600 km (gain about
  0.32 of max). Zoom 1.4 (the start view) gives about 40 000 km (silent). That meets SC-003 (≥ 10×). Since 2D and 3D use one
  formula with the same map camera, SC-005 holds by construction.
- **Status view** (no map): fixed gain `0.5 × MAX_GAIN`.
- **Alternatives**: MapLibre `getFreeCameraOptions()` (not defined for the globe projection);
  linear falloff (sounds abrupt; loudness is perceived logarithmically).

## R9. Falling gifts

- **Decision**: a pure module `map/model/gifts.ts` and its wiring in `sleighLayer.ts`.
  - **Emission** (FR-016): rate `AT_STOP_RATE = 6/s` while `phase === 'at-stop'`,
    `OVER_LAND_RATE = 1.5/s` while `in-flight && overLand`, else 0. Releases are scheduled on a
    grid of **simulation** time: one release every `1/rate` seconds of `nowUtc`, counted between
    the previous and current frame. If simulation time moves backwards or by more than 60 s in one
    frame (preview jump), there is no catch-up. At most 4 releases per frame. Fast preview
    speeds therefore never flood the scene.
  - **Physics** (FR-017), in team space (team length = 1, +Y up, +Z forward), closed form per
    age `τ` (real seconds) with linear drag `k = 1.4`:
    `v_air = (0, 0, −0.45)` in flight (air streams back past the moving sleigh), 0 when parked.
    Horizontal: `x(τ) = x0 + w·τ + (v0 − w)(1 − e^{−kτ}) / k`. Vertical with gravity `g = 0.9`:
    terminal `vt = −g / k`, `y(τ) = y0 + vt·τ + (v0y − vt)(1 − e^{−kτ}) / k`. Spin: random axis,
    2-6 rad/s. Gifts start at the back of the sleigh and are tossed out with a small upward pop
    (0.08-0.2), sideways (±0.3) and backwards (0.1-0.4 team lengths/s), so the drop fans out
    around the sleigh and still reads in a top-down view (tuned from screenshots).
  - **Lifetime**: 3 s. Opacity 1 until 50%, then smooth fade to 0. Scale 1 until 60%, then shrinks
    to 0 at the end.
  - **Look** (FR-018): one shared `BoxGeometry` and one merged ribbon geometry (two crossing thin
    bands plus a small bow). Wrapping colours from a 6-colour palette, gold or white ribbon, size
    0.8-1.3 × base 0.045. Seeded `mulberry32` PRNG, so the same seed gives the same gifts.
  - **Budget** (FR-019): a pool of `MAX_GIFTS = 36` (high quality) or 16 (low quality) groups
    of 2 meshes. Materials are per gift (opacity). The pool counts and visits its slots in
    place and poses are written into one reused object (`giftPoseInto`), so drawing gifts
    allocates nothing per frame. Only a release allocates its new gift spec.
  - **Reduced motion** (FR-020): rates halved, no spin, lifetime 1.8 s.
  - Gifts live in a group next to the team (same model matrix, so they follow heading and
    position). They are not under the team root, so the sleigh's bank and bob do not shake them.
  - Debug: `window.__SANTA_GIFTS__ = { active, released }` for e2e.
- **Rationale**: closed-form motion is exactly testable without frame timing (Constitution III).
  The simulation-time grid ties drops to delivery and makes them deterministic. Team space keeps
  gifts in proportion to the sleigh at every zoom (Clarification 3).
- **Alternatives**: physics engine (unjustified dependency); `InstancedMesh` (needs a custom
  shader for per-instance opacity; 36 gifts do not need it).

## R10. Sound preference

- **Decision**: `ViewPreferences.sound: boolean` (default `true`), parsed and serialised like the
  others. Store `setSound`. `SoundButton` in the map controls and in the status view.
  `aria-pressed` reflects sound on, label "Sound".
