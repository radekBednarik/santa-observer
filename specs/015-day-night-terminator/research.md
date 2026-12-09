# Research: Day and Night on the Map (specs/015)

All Technical Context unknowns are resolved below. Each entry: Decision, Rationale,
Alternatives considered.

## R1 – Sun position algorithm

**Decision**: A pure `sunPosition(utcMs)` in `@santa/core` (`src/sun/sun.ts`) using the NOAA /
Meeus low-precision solar formulas: Julian century from the instant, geometric mean longitude and
anomaly, equation of centre, apparent longitude (with the nutation/aberration term), mean obliquity
(corrected), declination δ and the equation of time E. The subsolar point is
`lat = δ`, `lng = normalise(-15° · (UT hours − 12) − E/4)` (E in minutes). From the subsolar
point, `sunElevationDeg(sun, lat, lng)` = `asin(sin φ sin δ + cos φ cos δ cos(λ − λs))` and the sun
direction as a unit vector in MapLibre's globe frame (`x = sin λ cos φ, y = sin φ, z = cos λ cos φ`,
same as `placement.ts`).

**Rationale**: Accuracy is about 0.01° in declination and a few seconds in the equation of time
for 1800–2100, well inside FR-001 (0.1°). About 30 lines of textbook maths, no dependency, pure and
deterministic (Constitution I). Living in `@santa/core` keeps 2D and 3D on the same sun (II).

**Alternatives considered**: `suncalc` (no subsolar point API, last release 2022, adds a dep for
30 lines); `astronomy-engine` (arcsecond accuracy, far more than needed, large). Astronomy Engine
is used **only offline** (via `npx` in a scratch directory, not a project dependency) to generate
the reference fixtures for SC-001, recorded with their source in the test file.

## R2 – Daylight level

**Decision**: `daylight(elevationDeg)` = 1 at elevation ≥ 0°, 0 at ≤ −18°, a smoothstep in
between (so the twilight fade has no visible edge at either end). `night = 1 − daylight`. The same
curve is used in the GLSL shading (per pixel) and in TypeScript (markers, gifts, glow, lights),
so all agree (SC-002). Model lighting uses a separate, wider curve for the sun's direct light
(R8) because a model above the ground still sees the sun's disc a little after ground sunset.

**Rationale**: Matches the user's choice (0° → −18° soft gradient, FR-005); one definition keeps
the views and layers consistent.

**Alternatives considered**: linear ramp (visible kinks at 0° and −18°); civil-twilight-only band
(not what the user picked).

## R3 – Drawing day and night on the map (2D and globe)

**Decision**: A MapLibre **custom layer** (`DayNightLayer`, WebGL2) that draws one world mesh
built with MapLibre's public `createTileMesh({ granularity: 128, extendToNorthPole: true,
extendToSouthPole: true })` for tile 0/0/0, projected with the prelude from
`args.shaderData` and `args.getProjectionData({ tileID: { wrap, canonical: {x:0,y:0,z:0} },
applyGlobeMatrix: true })` (the documented "custom layer with tiles to a globe" pattern). The
vertex shader converts each vertex (including MapLibre's special pole vertices) to the unit-sphere
normal and passes it as a varying; the fragment shader normalises it, computes the sun elevation
per pixel from a uniform sun vector, and outputs premultiplied colour (`blendFunc(ONE,
ONE_MINUS_SRC_ALPHA)`): a dark blue tint with alpha `night · nightAlpha`, plus a day-lift colour
with alpha `daylight · dayLift` (night map only), plus city lights (R4) added on the night side.
Depth test off; the globe prelude already clips the far hemisphere. In mercator it draws one copy
per visible world wrap (from the map bounds, capped to ±3 copies), in globe only wrap 0.

The sun vector uniform is recomputed **every frame** from the displayed instant (cheap: a few
dozen flops), so the terminator moves continuously and never jumps (FR-003).

**Rationale**: Per-pixel shading gives a perfectly smooth twilight gradient on both projections,
continuous across the antimeridian and covering both poles (pole vertices, FR-009), in one draw
call per world copy. The same mesh/shader works in 2D and 3D (II). No new dependency.

**Alternatives considered**:

- GeoJSON fill polygons of night bands (e.g. 18 nested polygons at 0…−18°): banding visible,
  polygon at the pole clipped by Web Mercator's ±85° limit (the North Pole home would sit outside
  the night), polygons rebuilt every tick, and city lights cannot be masked by a polygon.
- A full-screen pass reconstructing lat/lng from the depth buffer: MapLibre does not expose a
  globe depth suitable for this, and it differs between projections.
- three.js for the overlay: the sleigh layer's renderer could draw a sphere, but mercator 2D would
  need a separate path and three.js must not load in the 2D bundle (memory gotcha).

## R4 – City lights imagery

**Decision**: NASA **Black Marble 2016** (VIIRS) night lights, public domain (NASA imagery is not
copyrighted; credit "NASA Black Marble"). The Earth Observatory download host was unreachable from
the build machine, so the image was taken from NASA GIBS (`VIIRS_Black_Marble`, WMS GetMap,
EPSG:4326, 4096 × 2048) and reduced to a **city-lights mask**: the moonlit land and ice in the
composite are removed by keeping warm pixels only (`max(0, R − 0.85·B)`, levels 2–70%), saved as a
grayscale JPEG (≈ 220 KB) in `apps/web/public/textures/night-lights.jpg` (served by the existing
static container, no runtime third-party request). Its URL is a config value `nightLightsUrl`
(overridable like the other map URLs) so it is swappable (FR-019). Loaded once into a
single-channel WebGL texture with mipmaps; sampled in the fragment shader by equirectangular
coordinates from the per-pixel normal; colour warm sodium `(1.0, 0.78, 0.45)`, strength
`night · lights`, softened above zoom 6 where the 10 km pixels become blobs. Not loaded at all in
low quality (FR-008, SC-007); if loading fails, the shader runs with a zero texture and no notice
is shown (Clarification Q3). Attribution is added to the map's attribution control.

**Rationale**: One small static texture (≈ 0.5–1 MB) avoids tile plumbing and masks perfectly in
the same shader as the darkening. Public domain and self-hosted satisfies Principle IV and the
map-data constraint.

**Alternatives considered**: NASA GIBS `VIIRS_Black_Marble` WMTS tiles as a raster source
(sharper when zoomed in, but a raster layer cannot be masked by the night side without a custom
shader per tile, and adds a runtime external service); a higher-resolution 0.05° image (4× the
bytes for marginal benefit at the zooms the app uses most).

## R5 – Labels and borders dim, journey layers do not

**Decision**: Two instances of the day/night layer form a sandwich:

- **base** (`daynight-base`) inserted directly **under `country-border`**: strong darkening,
  city lights, the night-map day lift.
- **top** (`daynight-top`) inserted directly **above `city-label`** and under every journey layer:
  darkening only, at most 0.40 alpha, so borders and labels keep ≥ 60% of their brightness at full
  night (FR-015 asks ≥ 55%).

Strengths per basemap (initial values, tuned visually during implementation within the spec's
bounds):

| Basemap   | base night alpha | top night alpha | day lift (night map) | resulting full-night imagery                       |
| --------- | ---------------- | --------------- | -------------------- | -------------------------------------------------- |
| satellite | 0.65             | 0.40            | 0                    | (1 − 0.65)(1 − 0.4) = 0.21 (spec: 15–25%)          |
| night map | 0.25             | 0.40            | 0.20 of `#5a7fb8`    | night side slightly darker, day side ≥ 15% lighter |

The journey layers (glow, lights, stops, gifts, area, home, Santa) and the 3D sleigh layer are all
added after `city-label`, so they stay above both shading layers and are never darkened by them.

**Rationale**: Vector-tile labels carry no coordinates that a paint expression can use for a sun
calculation; the sandwich dims them by location with no per-feature work.

**Alternatives considered**: `global-state` + trig expressions on label paint (labels have no
lat/lng properties); one layer above labels (labels would dim as much as imagery, below 55%).

## R6 – Gift markers and 2D gift-giver / home markers dim

**Decision**: A pure `daylightAt(sun, lat, lng)` gives each marker its daylight. Delivered-gift
markers (`stops` source, numeric feature ids) get a `daylight` **feature-state** set for visited
stops on each daylight tick (R10); the `visited-gifts` `icon-opacity` multiplies its current value
by `0.55 + 0.45 · daylight`. Gift pops carry a `daylight` property (their source is rebuilt each
frame anyway). The Santa / Ježíšek marker and the home marker carry a `daylight` property in their
features (`santaFeature`, `homeFeature`), with `icon-opacity` `0.75 + 0.25 · daylight` (FR-014).
On the dark basemap, lower opacity reads as dimmer.

**Rationale**: Feature-state updates paint without re-tiling the GeoJSON and are cheap for a few
hundred stops once a minute.

**Alternatives considered**: `global-state` with the subsolar point and trig expressions in paint
(elegant, but data-driven paint re-evaluation on global-state change is not guaranteed for all
property types; feature-state is proven in this code base for `popping`).

## R7 – Christmas lights glow stronger at night

**Decision**: The `travelled` source gets `lineMetrics: true` and the `travelled-glow` layer gets
a **`line-gradient`** built from the path: sample the flown path at ≤ 24 evenly spaced points
(by cumulative length = `line-progress`), compute daylight at each, and interpolate the glow
colour's alpha from 0.35 (day) to 0.70 (night). The gradient is rebuilt on each daylight tick and
when the path grows by a step (throttled). The bulbs layer (`line-pattern`, lights and stardust)
is unchanged and never dims (FR-016).

**Rationale**: The path is one LineString; `line-gradient` is MapLibre's way to vary paint along a
line. `line-pattern` cannot be combined with `line-gradient`, but the glow layer has no pattern.

**Alternatives considered**: Splitting the path into day/night features (overlapping round caps
make visible beads on a blurred line); one global glow opacity from Santa's position (not
location-accurate along the path).

## R8 – 3D models lit by the real sun

**Decision**: A pure `modelLighting(sun, lat, lng, headingDeg, kind)` returns
`{ keyDir: Vec3 (model space), keyIntensity, keyColor, skyIntensity, skyColor, groundColor }`:

- The sun direction is expressed in the model's local frame: east/north/up at the position
  (`surfaceFrame`), rotated by the heading into the model axes (+X left, +Y up, +Z forward,
  `placement.ts`). Three.js scenes in the sleigh layer use model space as world space (the camera
  projection is the full model-to-clip matrix), so `DirectionalLight.position = keyDir`.
- Direct light strength: `smoothstep(−4°, +6°, elevation)` × 1.6 (key), warm `#ffb46b` near the
  horizon blending to white above 15°.
- Ambient (hemisphere) light: day 2.2 white/`#334466`; night 0.9 with a cool moonlight sky
  `#9fb4e0` and ground `#1a2238` (≥ 40% darker overall, SC-005).
- `kind: 'home'` raises the night ambient floor to 1.3 (polar-night readability, US4); emissive
  parts (windows, tree lights, lantern, star, Rudolph's nose, SELF_GLOW) are unchanged (FR-012).

Each builder (`sleighLayer` team, `jezisekModel`, `homeModel`, `stableModel`) already creates one
hemisphere + one directional light; they are exposed so the layer sets them every frame (team at
the team position, home at the home point). The 3D delivered gifts (vertex-coloured, unlit) get
their per-instance colour multiplied by `0.55 + 0.45 · daylight` of their stop.

**Rationale**: Directional light from the true sun makes the lit side face the sun (US2 AS1) with
two light objects already in place; pure maths is unit-tested, three.js wiring is not
(Constitution III).

**Alternatives considered**: Recomputing lights in globe ECEF space with a separate world camera
(the layer's whole camera model would change); per-pixel shadowing of the model by the Earth
(irrelevant at the model's size).

## R9 – Atmosphere halo follows the sun

**Decision**: MapLibre's globe atmosphere shader takes its sun from the style's **light**
(`getSunPos`): with `anchor: 'map'` the light position `[radial, azimuthal, polar]` is rotated by
the camera centre, bearing and pitch, i.e. it is fixed to the globe. A pure `lightPositionForSun(sun)`
inverts MapLibre's `sphericalToCartesian` + map-anchor rotation so the halo's sun points at the
subsolar point; `map.setLight({ anchor: 'map', position })` is called on each daylight tick in
globe view. Verified by a unit test that re-implements `getSunPos` for a few cameras and checks it
equals the globe-frame sun vector. The light only affects `fill-extrusion` and `hillshade`
otherwise, which the style does not use. Low quality keeps the atmosphere off as today.

**Rationale**: Uses MapLibre's own physically based halo (FR-017) with one style call per tick.

**Alternatives considered**: Drawing a custom halo (duplicates MapLibre's atmosphere).

## R10 – Update cadence

**Decision**: Per-frame (smooth) for everything already drawn every frame: the shading uniform
sun vector and the 3D lights. A **daylight tick** for the JS-side, per-feature work (gift
feature-state, glow gradient, atmosphere light, Santa/home marker daylight): whenever the
displayed time crosses a new 60 s bucket in high quality or a 300 s bucket in low quality, and on
view, basemap, bringer or style changes. FR-003's lag bound (1 min high, 5 min low) applies to the
ticked parts; the shading itself never lags.

**Rationale**: Per-feature work is the only cost that scales with data; a minute of sun motion
is 0.25°, below what markers can show.

**Alternatives considered**: Everything per frame (needless feature-state churn); everything per
minute (the terminator would step visibly while zoomed in).

## R11 – Low quality

**Decision**: In low quality the city-lights texture is not requested (and is released if quality
drops), the daylight tick is 300 s, and the atmosphere stays off (existing). Darkening, the
gradient and model lighting stay (FR-008).

## R12 – Testing strategy

**Decision**: TDD (Vitest) for: `sunPosition` against Astronomy Engine fixtures (subsolar point at
20 instants 2000–2100 within 0.1°; sunrise/sunset at 10 cities within 1 minute, found by bisection
on `sunElevationDeg`), `daylight`, `daylightAt`, `modelLighting` (frame maths, day/twilight/night
intensities, home floor), `lightPositionForSun`, the glow gradient builder, the shading strengths
plan per basemap, the tick bucketing, and the features' `daylight` property. The custom layer's
WebGL wiring is third-party drawing (not unit-tested). **E2E** (Playwright, compose stack): with a
fixed preview time, sample canvas pixels at a day point and a night point in 2D and 3D on
satellite and night map (night darker, day lighter on night map), check the debug
`data-subsolar` attribute matches the expected subsolar point, and check that low quality makes no
request for the city-lights texture.

**Rationale**: Constitution III: critical maths first, drawing via e2e.

**Frame rate (FR-020, SC-006)**: verified by measurement, not by a gating test. An e2e check that
the quality monitor stays `high` passed alone but failed under the full suite's four parallel
software-WebGL workers: it measures the machine's load, not the feature, and Constitution III
forbids tests that rely on timing. Measured on the compose stack (Chromium, SwiftShader, one
worker, 3D globe following Santa at 22:00 UTC with day and night, city lights and model lighting
on): median frame interval 16.0 ms on the night map and 17.0 ms on satellite (≈ 60 fps), quality
`high`. The shading adds one draw call per layer (two on the globe) over a ~16.6k-vertex mesh.
