# Research: 3D Santa, Sleigh and Reindeer on the Globe

**Feature**: `003-santa-3d-sleigh` | **Date**: 2026-12-06 | **Plan**: [plan.md](./plan.md)

All Technical Context unknowns are resolved below. Each entry: Decision, Rationale, Alternatives.

## R1. How to draw a 3D model on the MapLibre 6 globe

**Decision**: A MapLibre **custom layer** (`renderingMode: '3d'`) that renders with **three.js**
into MapLibre's own WebGL2 context. Each frame the layer builds one model-to-clip matrix on the
CPU (in float64) and gives it to a three.js camera; the scene itself has no camera transform.

How the matrix is built (verified in `maplibre-gl@6.20.0` sources,
`src/webgl/draw/draw_custom.ts`, `src/camera/globe_camera_math.ts` and
`src/shaders/glsl/_projection_globe.vertex.glsl`):

- `render(gl, args)` receives `args.defaultProjectionData`. While the globe is rendering,
  `mainMatrix` projects the **unit-sphere planet** (centre at the origin, `x = sin(lng)·cos(lat)`,
  `y = sin(lat)`, `z = cos(lng)·cos(lat)`) to clip space; `fallbackMatrix` is the mercator matrix
  for mercator coordinates `0..1`; `projectionTransition` (0..1) is the globe-ness.
- When the globe is not rendering (high zoom, or the 2D view), `mainMatrix` is the mercator matrix.
  `args.shaderData.variantName` tells which case applies.
- MapLibre's own 3D shader (`interpolateProjectionFor3D`) computes
  `clip = mix(fallback · mercatorPos, globe · spherePos, transition)`. Both terms are linear in the
  model's local vertex, so the exact same result is obtained with one blended matrix:
  `M = mix(fallback · Mmerc, main · Mglobe, transition)`, where `Mglobe` places the model in a
  local east/north/up frame on the unit sphere and `Mmerc` places it in mercator units
  (`MercatorCoordinate.fromLngLat`, `meterInMercatorCoordinateUnits`).
- The v5 helper `transform.getMatrixForModel` used by older MapLibre examples **does not exist in
  v6**, so the matrix code is ours: a small, pure, unit-tested module.

**Rationale**: MapLibre is already the single renderer for both views (001 plan, Key Design
Decision 1); a custom layer adds the model without a second canvas, keeps one camera and lets
MapLibre own projection changes. three.js brings glTF loading, skinned animation and materials,
which would be a lot of custom WebGL otherwise (Constitution IV: reuse).

**Alternatives considered**:

- _deck.gl `ScenegraphLayer` via `@deck.gl/mapbox`_: large dependency tree (luma.gl, loaders.gl),
  its MapLibre-globe interleaving is newer and less proven, and it would be a second rendering
  framework for one object.
- _Hand-written WebGL glTF renderer using `shaderData.vertexShaderPrelude`/`projectTileFor3D`_:
  exact projection by construction, but skinning, glTF parsing and animation would all be custom
  code. Rejected (Constitution IV).
- _A separate three.js canvas over the map_: two cameras to keep in sync, no shared depth, and
  pointer events to forward. Rejected.
- _CesiumJS_: a second globe engine; the 3D view already runs on MapLibre's globe.

## R2. three.js version, loading and bundle impact

**Decision**: `three@~0.187.0` (MIT; latest release 2026-10-30; maintained) as a runtime
dependency, `@types/three@~0.187.0` as a dev dependency. `three`, `GLTFLoader` and
`SkeletonUtils` (from `three/addons`) are imported **only** by the sleigh-layer module, which
`MapView` loads with a dynamic `import()` the first time the 3D view is shown. Vite emits it as a
separate chunk.

**Rationale**: Visitors who stay in 2D download neither three.js nor the model (FR-011, SC-004).
The three.js renderer shares MapLibre's context (`new WebGLRenderer({ canvas, context: gl })`,
`autoClear = false`) and calls `renderer.resetState()` before drawing, the documented pattern for
sharing a context.

**Alternatives considered**: _A lighter glTF-only renderer (e.g. `@loaders.gl` + custom
shaders)_: still needs skinning and materials; no meaningful saving after gzip. _Eager import_:
adds ~150 KB gzip to the first load for everyone. Rejected.

## R3. Model assets (CC0) and how they are composed

**Decision**: Ship a small set of CC0 glTF binary files (`.glb`) chosen by the asset search
(results recorded in [assets.md](./assets.md)): a sleigh, a reindeer (with a run/gallop clip when
available) and Santa. The **team is assembled at runtime** in three.js: one sleigh, one Santa, and
nine clones of the reindeer (`SkeletonUtils.clone`, so each has its own skeleton for animation),
laid out by a pure layout function (four pairs plus Rudolph in front). Rudolph's nose is a small
project-made sphere with an unlit (`MeshBasicMaterial`) red material plus a soft additive glow
sprite, attached at the reindeer's nose point. Colours may be adjusted in code (material colour
overrides). If a source file is too heavy, it is simplified once offline with the
`@gltf-transform/cli` (`npx`, not a project dependency) and the command is recorded in
`assets.md`. Files live in `apps/web/src/map/model/assets/` and are imported with Vite's `?url`,
so they get hashed, immutable `/assets/` URLs under the base path (FR-013) and are fetched only
when the layer loads them.

**Rationale**: Runtime composition avoids a build-time asset pipeline and a merge tool as a
dependency, keeps each CC0 source file intact (simple provenance, FR-014), and makes the layout a
testable pure function. One reindeer file reused nine times keeps the download small.

**Alternatives considered**: _Merging into one `.glb` with a script_: an extra tool chain for no
user-visible gain. _Draco/meshopt compression_: needs a decoder (WASM) download and CSP changes;
not needed within 1 MB. _Building the model from primitives in code_: the user chose CC0 assets;
kept only as the fallback for any piece with no CC0 source.

## R4. On-screen size that grows with zoom

**Decision**: Target length of the team in CSS pixels:
`sizePx(zoom) = clamp(BASE_PX · 2^(GROWTH · (zoom − BASE_ZOOM)), BASE_PX, capPx)` with
`BASE_PX = 48` (1.5 × the 32 px flat sleigh icon), `BASE_ZOOM = 1.4` (the app's start zoom),
`GROWTH = 0.6` (grows, but slower than the map), and `capPx = min(viewportW, viewportH) / 5`.
Pixel size is converted to model units: on the globe the planet radius in pixels is
`512 · 2^zoom · cos(centerLat) / (2π)` (MapLibre's `getGlobeRadiusPixels`), so one CSS pixel is
`1 / radiusPx` unit-sphere units; in mercator one pixel is `1 / (512 · 2^zoom)` mercator units.

**Rationale**: Matches the clarified spec (≈1.5 × icon at the widest zoom, cap at one fifth of
the shorter screen side) with a deterministic, unit-testable formula.

**Alternatives considered**: _Real-world scale_: invisible at globe zoom. _Fixed pixel size_:
the user chose "grows when zoomed in".

## R5. Orientation, altitude and occlusion

**Decision**:

- Local frame at Santa's position: east = `(cos lng, 0, −sin lng)`, north =
  `(−sin lat·sin lng, cos lat, −sin lat·cos lng)`, up = the surface normal. The model's forward
  axis is rotated from north by Santa's heading (clockwise, compass degrees). At the exact poles
  the east vector is taken from the longitude anyway (the formula is defined there), so the frame
  never degenerates (FR-016); heading at the pole comes from the core as today.
- Hover altitude: 0.15 × the model's current length above the surface (presentation only).
- Far side of the globe: the layer tests Santa's surface point against
  `defaultProjectionData.clippingPlane` (the same horizon plane MapLibre's shaders use) and skips
  drawing when it is behind the horizon (FR-015). The model is drawn last, with its own depth
  (depth cleared before drawing), so its parts sort correctly and it draws over the path and
  stop dots near Santa.

**Rationale**: Pure functions of `(lng, lat, heading, zoom, viewport)`, testable without WebGL.
Using MapLibre's own horizon plane keeps the model consistent with the other markers.

**Alternatives considered**: _Depth-testing against the globe's depth buffer_: the basemap does
not reliably write depth for every case, so behaviour would differ by style. Rejected.

## R6. Animation and low quality

**Decision**: Display-only animation from the frame clock (`performance.now()` passed to
`render`), never from the simulation (Constitution I, FR-009). A pure function
`animationFrame(quality, tMs)` returns `{ clipTime, bob, noseGlow }`. In `high` quality:
`clipTime` advances, the sleigh bobs (±4 % of model length, 1.6 s period) and the nose glow
pulses (0.65..1.0, 1.2 s period). In `low` quality: `clipTime = 0` (a fixed pose), `bob = 0`,
`noseGlow = 1`. If the reindeer file has no animation clip, a procedural leg-free "gallop bob"
per pair (phase-shifted) is used instead. While the model is visible and animated, the layer asks
MapLibre for the next frame (`triggerRepaint`).

**Rationale**: Reuses the existing quality monitor (reduced motion, slow devices) and stays
deterministic for tests (pose is identical in low quality).

## R7. Presentation state and fallbacks

**Decision**: A small pure state machine per map: `idle → loading → ready | failed`. While the
view is 3D and the state is not `ready`, the existing flat `santa` symbol layer stays visible;
when `ready`, the symbol layer is hidden in 3D (`layout.visibility = 'none'`) and shown again in
2D. Load failures (network, parse, WebGL errors in the first draw) move to `failed` for the rest
of the session, log once with `console.error`, and keep the flat picture (FR-011, FR-012). The
state is exposed as `data-santa-model` on the map container for tests and debugging, like the
existing `data-view` and `data-quality`.

**Rationale**: Exactly one Santa representation at any time (FR-006); no blocking error.

## R8. Follow tilt

**Decision**: `FOLLOW_PITCH_3D = 50`. The follow controller sets `pitch: 50` in its `jumpTo` while
following on the globe and `pitch: 0` in mercator. Applying a view (`applyView`) resets the pitch
to 0, so entering 3D without following and switching to 2D are untilted as today. After a user
gesture stops following, no further `jumpTo` is made, so the tilt stays (FR-008). Bearing is
never changed (north up, Clarifications). MapLibre's default `maxPitch` (60) allows 50 on the
globe.

**Rationale**: Smallest change to the existing controller; its user-gesture detection is
unchanged and our own `jumpTo` calls carry no `originalEvent`.

**Update (T012 visual check)**: tilted over the whole globe (zoom 1.4) Santa sits on the horizon
and the team is seen edge-on. While following on the globe, the camera also zooms in to at least
`FOLLOW_MIN_ZOOM_3D = 4`; a closer zoom is kept. Mercator following never changes the zoom.

## R9. Serving the model

**Decision**: The `.glb` files are emitted to `/assets/` (hashed, `immutable` caching, already
configured in Nginx). Nginx gets the `model/gltf-binary glb` MIME type and gzips it
(`gzip_types` += `model/gltf-binary`). CSP: `GLTFLoader` turns embedded images into `blob:` URLs
and, in Chromium, reads them with `fetch()`, so `connect-src` gains `blob:` (found in the T012
visual check; blob URLs can only be created by the page's own scripts, so this adds no new origin).
`img-src` already allows `blob:`.

## R10. Testing strategy (Constitution III)

**Decision**:

- **TDD, Vitest (pure)**: placement matrices (globe and mercator frames, heading, poles, date
  line, blend at transitions), size formula, occlusion test, team layout (9 reindeer, Rudolph in
  front, pairs), animation parameters per quality, the presentation state machine, follow pitch
  rules, and an asset budget test (sum of `.glb` sizes ≤ 1 MB, credits listed for every file).
- **Not unit-tested**: three.js and MapLibre rendering themselves (third-party behaviour).
- **Playwright (deployed stack, Chromium)**: 3D view reaches `data-santa-model="ready"` and the
  model's projected screen point (exposed as `window.__SANTA_MODEL__`) matches Santa's position;
  2D view never requests a `.glb`; a blocked `.glb` gives `failed` with Santa still shown; reduced
  motion gives an unanimated model; follow in 3D gives a 50° pitch and a drag keeps it.
