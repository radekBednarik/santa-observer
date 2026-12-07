# Research: Festive Enhancements

## R1 – Visited-city gifts in 2D (and as the 3D fallback)

- **Decision**: a MapLibre `symbol` layer `visited-gifts` on the existing `stops` source.
  `icon-image` is `gift-<index % 6>` (6 wrapping colours), `icon-opacity` is driven by the
  existing `visited` feature state plus a `popping` state (hidden while its pop is drawn),
  `icon-allow-overlap` and `icon-ignore-placement` are on so no gift is culled. The `stops`
  circle layer makes visited dots fully transparent while gifts are shown. Visibility of the
  whole layer follows `flatGiftsVisible(presentation, view)` (same rule as the flat sleigh).
- **Pop (2D)**: a tiny `gift-pops` GeoJSON source with one point per running pop and a
  data-driven `icon-size` from a `scale` property, refreshed each frame while any pop runs
  (≤ 3 features). The base gift is hidden through `popping` feature state during its pop.
- **Gift pictures**: 6 SVG strings built in code (paper colour, ribbon, bow), loaded through the
  existing `loadImage` as data URLs, 2x pixel ratio.
- **Alternatives**: `icon-size` from feature state is not allowed (layout property); a
  separate source for visited gifts would duplicate the stops data.

## R2 – 3D gift boxes on visited cities

- **Decision**: drawn by the existing three.js custom layer (`sleighLayer.ts`) as two
  `InstancedMesh` objects (paper box, ribbon + bow) of 340 instances, unlit
  `MeshBasicMaterial` with baked per-face shade (vertex colours) and per-instance colour. For
  each visited stop a pure function computes the **full clip matrix** (MapLibre's
  `mainMatrix` × model matrix, blended with the mercator fallback during the globe→mercator
  transition, exactly as the sleigh) and writes it as the instance matrix; the camera uses an
  identity projection for this pass. Unvisited or behind-the-horizon instances get a zero
  scale. Gift size: `giftSizePx(zoom)` = 0.22 × `sizePx` (always under the sleigh), min 7 px.
- **Why unlit**: instance matrices are clip-space matrices, so three.js normal transforms
  would be meaningless; baked shading also matches the "self-glow" look of the team and costs
  nothing.
- **Fallback**: they share the sleigh layer's lifecycle; when it is `ready` in 3D the flat
  gifts are hidden, otherwise (loading, failed, 2D) the flat gifts show (spec Clarification).
- **Alternatives**: a second custom layer with its own renderer (doubles state resets);
  MapLibre `fill-extrusion` boxes (no ribbon/bow, wrong look).

## R3 – Pop timing

- **Decision**: a pure `createPopTracker({ maxConcurrent: 3, durationMs: 700 })` fed with
  `(visitedCount, nowMono, reducedOrLow)`. A rise of exactly the stops arrived since the last
  frame starts pops only if the rise is small (arrivals at normal pace) – more than 3 new
  arrivals at once is a jump: no pops. It reports per-stop `scale(t)` (overshoot easing
  0 → 1.35 → 1). A fall (time back) cancels pops of unvisited stops.
- Under reduced motion / low quality no pops start (FR-005).

## R4 – Procedural sleigh team

- **Decision**: `sleighModel.ts` builds a `Group` in team space (same axes as `layout.ts`,
  +Z forward, +Y up, total team length 1) with named parts:
  - `sleigh-body`: `ExtrudeGeometry` of a side profile (low back, seat step, high scrolled
    front curl drawn with bezier curves), extruded across the width, red with a gold
    `TubeGeometry` trim along the top edge.
  - `runners`: two `TubeGeometry` runners along a curve that curls up and back at the front,
    gold, with struts down from the body.
  - `bench`: a padded seat at the front of the body.
  - `santa` (seated): legs bent forward (thigh + shin cylinders, black boots), torso (red
    capsule) with white trim and black belt with gold buckle, head (skin sphere), white beard
    (squashed sphere), red cone hat with white brim torus and bobble, arms forward to the
    hands at lap height, white mittens.
  - `reins`: two thin `TubeGeometry` curves from Santa's hands with a slight sag to the
    harness point of the rear reindeer pair, dark leather with gold buckles.
  - `sack`: big lumpy sack (`LatheGeometry` profile, deep red/brown) with tied neck, plus a
    pile of 4–5 wrapped boxes, all behind the bench.
  Shared geometry; `MeshStandardMaterial` with the existing self-glow factor so it reads on the
  night globe. A pure `sleighAnchors()` returns hands, harness and sack points used by both
  the builder and the tests (reins endpoints, sack behind Santa, Santa on the bench).
- **Classic sleigh references**: Victorian "Santa sleigh" illustrations – swan-neck / scroll
  front, curled runners, red lacquer with gold filigree, Santa on a front seat with the toy
  sack heaped behind. Our model follows that silhouette.
- **Layout change**: `teamLayout()` keeps the reindeer rows and size, the sleigh length
  (0.27 before normalising); the `SOURCE.sleigh`/`SOURCE.santa` scaling disappears because the
  model is built directly in team units. Falling gifts release from the sack top
  (`RELEASE_Z/Y` from `sleighAnchors`).
- **Assets**: `sleigh.glb`, `santa.glb` deleted with their credits; `reindeer.glb` remains
  (FR-016).
- **Alternatives**: CC0 downloads (user chose custom-built); skinned seated Santa (needless).

## R5 – Christmas-lights trail

- **Decision**: two line layers on the `travelled` source:
  - `travelled-glow`: wide blurred warm line (`line-blur`, opacity 0.35) for a soft halo.
  - `travelled` (same id as today, so existing references keep working): `line-pattern:
    'lights'`, width 10 px. The pattern image (48 × 20 logical px at 2x = 96 × 40) holds a
    dark-green wire (slight wave) and 4 bulbs (red, green, gold, blue) each with a base cap,
    a bright core and a soft halo.
  - `lightsFrame(step)` (pure) returns RGBA pixels for animation step `step`: the bulb
    colours stay in place, while brightness follows a chase pattern (the "lit" bulb index
    advances along the line direction, i.e. towards Santa, as the path runs home → Santa) plus
    a deterministic twinkle per bulb. MapView swaps frames with `map.updateImage('lights',
    frame)` every 250 ms (4 changes/s, FR-018); in low quality it sets the all-lit frame once
    and stops.
- **Why**: `line-pattern` keeps bulbs evenly spaced in screen pixels at every zoom and works in
  both projections; `updateImage` re-uploads one small texture without re-laying out the line.
- **Alternatives**: symbol bulbs along the line (no per-bulb colour sequence, collisions);
  custom WebGL line layer (complex); dasharray (one colour).

## R6 – Snowfall

- **Decision**: `<Snowfall>` renders a full-page `<canvas>` with `pointer-events: none`,
  `aria-hidden`, above the map and panels' backgrounds but below nothing input-related (pure
  overlay). A pure `snow.ts` keeps a seeded flake list: count = 80 (40 when width < 600 px),
  radius 1–3 px (2–6 px across), alpha 0.45–0.9, fall speed so crossing the screen takes
  8–16 s, slow sine sway. `step(flakes, dtMs, size)` mutates in place (no allocation).
  Active iff `snow && !reducedMotion && renderQuality !== 'low'`; when inactive the canvas is
  not mounted. `requestAnimationFrame` stops naturally in hidden tabs; `dt` is capped.
- **Quality**: `MapView` already owns the quality monitor; it mirrors quality into the store
  (`renderQuality`) so the overlay can follow it. Status view (no map) uses reduced motion only.
- **Alternatives**: CSS-only snow (many DOM nodes, no quality control); a library
  (unnecessary dependency).

## R7 – Festive typeface and palette

- **Decision**: `@fontsource/mountains-of-christmas` (weights 400/700, latin subset) imported
  in `main.tsx`, used for the title, headings, countdown numbers and panel titles with
  `font-family: 'Mountains of Christmas', Georgia, serif`. Body text stays system UI.
  Licence Apache-2.0 (Google Fonts), credited in About.
- **Palette** (`festive/palette.ts` mirrors the CSS variables for a contrast test):
  night `#0b1a2e`, panel `#102a1e` (deep pine, 92% opacity), text `#fff8ec`, muted
  `#d9cdb8`, gold `#ffd166`, red `#d62839` (decoration and button fills with white text),
  green `#1f7a3a`, snow `#ffffff`. Text pairs must reach 4.5:1 (normal) or 3:1 (large).
- **Decoration**: CSS only – a candy-stripe top border (`repeating-linear-gradient` red/white)
  on panels, a holly sprig (inline SVG data URL: two leaves + three berries) in a panel corner
  via `::before`, gold focus rings, buttons in pine with gold borders and red when pressed.
  Decorations sit outside content padding and are `pointer-events: none`.
- **Alternatives**: an image-based theme (heavier, harder to keep contrast).

## R8 – Testing approach

- Unit (TDD): prefs `snow`; pop tracker; gift colour and flat visibility; visited gift instance
  placement (scale 0 for unvisited / hidden, size rule); lights frames (bulb colours, chase
  moves along +x, still frame all-lit, frames differ); snow simulation (count, bounds, crossing
  time, determinism); palette contrast; sleigh builder (named parts, Santa seated above bench
  and in front of sack, reins start at hands and end at harness, sack behind Santa).
- E2E (Playwright, injected clock as existing tests): visited gifts expose counts through
  `data-visited-gifts` on the map container; lights expose `data-lights-step` which changes in
  high quality and stays in low; snow toggle persistence (`data-snow` on the app root); 3D model
  exposes the built part names through `window.__SANTA_MODEL_PARTS__`; existing sleigh-model
  "not downloaded in 2D" test adapted to the reindeer file only.
