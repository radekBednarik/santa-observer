# Research: Starry Sky Around the Globe

## R1. Star catalogue

- **Decision**: Yale Bright Star Catalogue, 5th revised edition (BSC5, Hoffleit & Warren 1991),
  fixed-width `bsc5.dat.gz` from the Harvard TDC mirror
  (`http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz`, also NASA ADC / CDS V/50). Keep the 5,080
  stars with V ≤ 6.0 and a J2000 position. Fields: RA (bytes 76–83), Dec (84–90), Vmag (103–107),
  B−V (110–114, missing for 53 stars: use 0.6, a sun-like white) and the HR number.
- **Rationale**: public scientific data distributed by NASA ADC, usable with attribution; exactly the
  naked-eye sky; small. Sirius (HR 2491: 06h45m08.9s −16°42′58″, V −1.46, B−V 0.00) checked by
  hand.
- **Alternatives**: HYG v4 (CC BY-SA 4.0: share-alike on derived data, bigger); Hipparcos (far more
  stars than needed); a procedural field (rejected by the user).
- **Shipping format**: `apps/web/src/map/sky/stars.json`, `{ "version": 1, "source": "BSC5",
  "stars": [ra_cdeg, dec_cdeg, vmag_cmag, bv_cmag, ...] }` with integers in hundredths (0.01° is
  0.6″ of arc, far below the 0.5° budget). About 5,080 × 4 integers: ~95 KB raw, ~40 KB gzip.
  Loaded by dynamic `import()` the first time the globe draws, so 2D visitors never download it.
  Validated on load (version, length multiple of 4, ranges) by `catalogue.ts` (tested).
- **Generator**: `apps/web/scripts/make-sky.ts <bsc5.dat.gz>` (Node, no new dependency: `zlib`),
  committed so the data can be rebuilt. The file goes in `.prettierignore`.

## R2. Milky Way picture

- **Decision**: NASA SVS "Deep Star Maps 2020" (Ernie Wright, SVS 4851), map
  `milkyway_2020_4k.exr`: "the Milky Way background in celestial coordinates … a version of the
  star map that omits the bright (Hipparcos and Tycho) stars." Plate carrée, ICRF/J2000, centred on
  RA 0h with RA increasing to the left. Converted once with ImageMagick:
  `magick milkyway_2020_4k.exr -resize 2048x1024 -evaluate multiply 6 -gamma 2.2 -level 22%,100%
  -blur 0x0.6 -quality 62 -define webp:method=6 milky-way.webp` → 123 KB.
- **Rationale**: matches the catalogue's frame (no reprojection), has no bright stars (so no double
  stars over the catalogue's points), real Gaia DR2 data, free to use with credit
  ("NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC").
  The black level removes the grainy faint-star haze, so the texture compresses well and the
  shader's dimming keeps it subtle.
- **Alternatives**: ESO Milky Way panorama (Serge Brunier, CC BY 4.0): galactic coordinates and
  contains bright stars; SVS `starmap_2020` (has the bright stars baked in); procedural band
  (the user chose a photograph).
- **Texture coordinates**: for a sky direction with right ascension α and declination δ:
  `u = 0.5 − α / 360°` (wrapping, RA increases to the left with RA 0 at the centre), `v = 0.5 − δ /
  180°`. Checked with the Galactic Centre (α 266.4°, δ −28.9°) and the Magellanic Clouds, visible
  in the picture at the expected places.
- **Shipping**: imported in `skyLayer.ts` with `?url`, so Vite hashes it into `/assets/*.webp`
  (already asset-first in `apps/edge/wrangler.jsonc`, immutable caching on the Pi). Fetched only
  when the plan says `milkyWay: true` and the globe draws, released when quality drops.

## R3. Where to draw: one custom layer at the bottom of the style

- **Decision**: a `renderingMode: '2d'` MapLibre custom layer added before the first style layer
  (`land`). It draws only when `args.shaderData.define` contains `GLOBE`; on the flat map it returns
  at once.
- **Findings (MapLibre 6.20 `painter.ts`)**: each frame clears, draws the sky (`sky-color`, opaque),
  runs the opaque pass, then the translucent pass bottom-to-top (custom layers are drawn here), and
  draws the atmosphere halo last, alpha-blended over everything. So stars drawn by a bottom layer sit
  over the sky colour and under the halo: the halo dims them near the limb for free (clarification on
  the halo edge).
- **Earth must hide stars without relying on pass order**: the `land` background may be drawn in
  the opaque pass (before our layer), so pixels already drawn on the globe could be overwritten.
  The layer therefore tests every star (and every Milky Way pixel) against the unit sphere
  analytically (R5), and never writes depth.
- **Alternatives**: a second canvas behind a transparent map (the sky colour and halo would need to
  become transparent; DOM compositing cost; pointer layering); three.js scene (the 2D bundle must
  not pull three.js, and it adds a second renderer pass).

## R4. Projection of a direction

- **Decision**: MapLibre's globe `mainMatrix` (`args.defaultProjectionData.mainMatrix`) maps
  unit-sphere positions in the globe frame (x = sin λ cos φ, y = sin φ, z = cos λ cos φ, the frame of
  `sunPosition().vector`) to clip space. A star is the direction `d` in that frame; its clip
  position is `M · (d, 0)` (translation dropped: a point at infinity). `w ≤ 0` means behind the
  camera (skip). The vertex shader sets `z = 0` so the point is never depth-clipped.
- **Sky turn**: the globe frame is Earth-fixed. A star at (α, δ) appears over longitude
  `λ = α − θ`, latitude `φ = δ`, where θ is the Greenwich mean sidereal angle. Star unit vectors are
  stored in the celestial frame (`x = sin α cos δ, y = sin δ, z = cos α cos δ`) once, and turned by
  a 3×3 rotation about y by −θ, passed as a uniform.
- **Point size**: stars are infinitely far, so size depends only on magnitude and device pixel
  ratio, never zoom (clarification).

## R5. Camera position and Earth occlusion

- **Decision**: the camera centre `C` in globe units is the point that projects to clip
  `(0, 0, 1, 0)`: `C = dehomogenise(M⁻¹ · (0, 0, 1, 0))`. Computed once per frame in TypeScript
  (`skyMath.ts`, tested with a synthetic perspective × look-at matrix) and passed as a uniform.
- **Occlusion**: a ray `C + t·d` hits the unit sphere when `b = C·d < 0` and the distance of closest
  approach `√(|C|² − b²) < 1`. Stars fade over a closest-approach range of 1.0 → 1.004 to avoid a
  hard pixel edge in low quality (no halo). The Milky Way does the same per pixel, with its view
  direction from `M⁻¹` (clip → world) minus `C`.
- **Projection transition**: past MapLibre's globe-to-mercator transition (`projectionTransition <
  1`, very close zoom) the matrix is a blend; the sky is multiplied by `projectionTransition` and
  skipped at 0. At those zooms Earth fills the view anyway.

## R6. Sidereal angle

- **Decision**: IAU 1982 GMST, `θ = 280.46061837° + 360.98564736629° · D + 0.000387933° · T² −
  T³ / 38,710,000` with `D` days and `T` centuries since J2000.0 (UT1 ≈ UTC; |UT1−UTC| < 0.9 s is
  0.004°). Lives in `packages/santa-core/src/sky/sidereal.ts`, exported, tested against published
  values (e.g. 2000-01-01T12:00Z → 280.4606°, and ~6h of UTC → 90.25° of turn).
- **Rationale**: accurate to well below 0.01° for this century; pure; same frame as `sunPosition`.

## R7. Star look (subtle, natural)

- **Brightness**: `t = clamp((6.0 − V) / 7.5, 0, 1)` (V = −1.5 Sirius → 1, V = 6 → 0).
  Alpha `0.3 + 0.7 · t^1.2`; size (CSS px) `1.3 + 2.2 · t^1.5` (tuned on screen from a first `0.16 + 0.84 · t^1.4`, `1.1 + 2.0 · t^1.6`, which left the sky nearly empty), times the device pixel ratio
  (capped like the map's). Each point is a soft disc (Gaussian core, 1 px feather) so faint stars
  are sub-pixel-looking dots and bright ones small and crisp.
- **Colour**: B−V → temperature with Ballesteros (2012), `T = 4600 K (1/(0.92 BV + 1.7) +
  1/(0.92 BV + 0.62))`; temperature → sRGB with a blackbody fit (Tanner Helland's approximation);
  then mixed 40 % towards white to stay natural (Rigel blue-white, Betelgeuse orange, Antares
  orange-red). Precomputed per star on load (tested).
- **Twinkle (high quality only)**: a fixed hash of the star's catalogue index picks about 1 star in 5; each has a
  period of 2–6 s and a phase from the same hash; brightness `1 − 0.25 · (0.5 + 0.5 sin(2πt/P + φ))`
  (never above its base, at most 25 % dimmer). `t` is the frame time from `performance.now()`
  (presentation only). The twinkle advances only when the map repaints: the layer never asks for
  extra frames, so a still map stays still and costs nothing (perf constraint).

## R8. Quality plan

- **Decision**: `skyPlan(quality)` → `{ stars: true, milkyWay: quality === 'high', twinkle:
  quality === 'high' }`. The quality monitor already returns `low` under `prefers-reduced-motion`,
  so reduced motion has no twinkle (FR-011) without a separate input. MapView calls
  `sky.setPlan(plan)` where it already pushes quality to the day/night controller.
- **Milky Way loading**: `fetch` + `createImageBitmap` (like the city lights), RGBA8 texture with
  mipmaps, `REPEAT` in s, `CLAMP_TO_EDGE` in t; a failed load is ignored (FR-012); a generation
  counter drops late loads after a plan change or removal.

## R9. Performance

- ~5,080 `POINTS` with a tiny shader and one full-screen triangle with one texture fetch per pixel:
  negligible GPU, almost no CPU (one 4×4 inverse and a few uniforms per frame). Measured with
  `pnpm --filter @santa/web perf --width 1280 --height 720`, side by side against `main` (two
  `vite preview --bypass-lock` servers, alternating `--runs 1` about 11 rounds, compare medians, per
  the feature 022 note).

## R10. Testing strategy

- **Unit (TDD)**: `siderealAngleDeg`; catalogue parse/validate (generator parse of a BSC5 line;
  runtime validation of stars.json shape); `starLook` (size/alpha monotonic and bounded, colours for
  B−V −0.03 / 0.65 / 1.85, twinkle bounds and subset ≈ 20 %, deterministic); `skyMath` (rotation of
  6 h ≈ 90°, Polaris near the axis, camera recovery from a synthetic matrix, occlusion behind and
  beside the sphere, screen projection of a direction); `skyPlan`.
- **E2E** (`starry-sky.spec.ts`, 1280×800, fixed preview instant, reduced motion so no twinkle):
  zoom out on the globe; the `__SANTA_SKY__` hook (contract) gives screen positions of named bright
  stars computed from the same `skyMath` and the live matrix; screenshot pixels there are clearly
  brighter than the sky colour, the globe centre is unchanged, a star direction behind Earth is
  reported occluded; in 2D the layer draws nothing and the hook reports `drawn: false`; low quality
  requests no `milky-way*.webp`.
