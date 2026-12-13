# Research: Render CPU Budget

All numbers below come from the prototype measurement (prototype of `apps/web/scripts/perf/measure.ts`, see
[contracts/perf-cli.md](contracts/perf-cli.md)) against the `main` build of 2026-12-13
(`b116d05`), headless Chromium with SwiftShader, 640x400 viewport, 3 runs of 6 s after 5 s of
warm-up, median. "Total" = main thread + map background threads (Web Workers), processor time
per second of wall time.

## R1. Where the processor time goes today

**Decision**: Treat the three changes as real candidates; the marker change is the largest in 2D,
the path change the largest in 3D, the cap the largest on fast displays.

**Evidence**:

| Scenario (late in the journey, 316 stops) | Main ms/s | Workers ms/s | Total ms/s | fps |
|---|---:|---:|---:|---:|
| 2D, vsync (60 Hz) | 175.7 | 114.9 | 287.1 | 60.1 |
| 2D, no frame-rate limit (R3: rejected method) | 482.1 | 281.5 | 763.7 | 292.9 |
| 3D, vsync | 192.2 | 49.9 | 241.7 | 44.5 |
| 2D, Santa's per-frame data update switched off (ablation) | 92.7 | 33.3 | 126.5 | 60.0 |
| 3D, same ablation | 181.9 | 41.0 | 222.9 | 47.3 |
| 2D, path updates switched off (ablation) | 155.7 | 81.4 | 235.6 | 60.1 |
| 3D, same ablation | 159.5 | 9.8 | 169.5 | 44.5 |

A tally of the messages the page posts to the map's workers over 5 s (2D, late) explains it:

- `santa`: 300 data loads (60/s) and 1 200 tile reloads (4 tiles per load). Each reload of the
  marker's symbol tile asks the main thread for the marker's icon images, and the replies carry
  about **12 MB/s** of image data (376 replies, 61 MB in 5 s).
- `travelled` and `travelled-glow`: 19 loads each (about 4/s), about **220 KB per load**, so
  1.7 MB/s copied plus a full re-index of a line of several thousand points on every load. The
  glow source is loaded even while its layer is hidden (the glow is shown for Ježíšek only).

So the upper bounds are: marker -56 % (2D) / -8 % (3D, where the 3D figure hides the flat
marker); path -18 % (2D) / -30 % (3D); cap: see R3 and results.md (the no-limit figure here overstates it).

**Alternatives considered**: a JavaScript CPU profile per function. Not needed: the ablations
answer the keep-rule question directly and the message tally explains the mechanism.

## R2. Measuring processor time

**Decision**: Playwright launches headless Chromium; the page is opened with a fake server time
(`/api/time` routed, so the journey is "live" at a fixed moment, early or late), stubbed tiles
(as in the e2e suite) and seeded preferences. After a warm-up a Chrome DevTools Protocol trace
(`toplevel` and `devtools.timeline` categories) is recorded for a fixed number of seconds. The
summary sums the thread time (`tdur`, falling back to `dur`) of top-level `RunTask` events on the
renderer main thread (`CrRendererMain`) and on dedicated workers (`DedicatedWorker thread`).
Journey frames are counted by wrapping the `window.__SANTA_STATE__` property, which the ticker
assigns once per update. At least 5 runs, median; the spread (max-min over median) is printed so
noise can be compared with the 10 % bar.

**Rationale**: thread time measures real processor work and is independent of the software
graphics, which runs in the GPU process and is excluded. No new dependency (Playwright is
already a dev dependency). The fake server time avoids Playwright's fake clock, which would also
fake `requestAnimationFrame` and so the frame rate under test.

**Alternatives considered**: `Performance.getMetrics` (main thread only, no workers); the
Firefox profiler (not scriptable here); running the preview at a high speed to reach a late
moment (minutes per run, and the speed is not what the changes depend on).

## R3. Simulating a fast display

**Decision**: The CLI's `--hz <rate>` replaces the page's `requestAnimationFrame` (before any app
script runs) with a timer-driven frame clock: all queued callbacks run together once per period,
with the frame time as their timestamp, exactly one period apart (or whole periods skipped when
the page was too busy). `--hz 144` simulates the owner's monitor; MapLibre's own render loop and
the snowfall run at that rate too, as on a real 144 Hz display. The viewport is 640x400 by default
so that software WebGL does not limit the 2D frame rate (3D stays about 45 fps, bound by the
software drawing of the 3D figure, so the cap is judged on the 2D scenarios).

**Evidence**: baseline `2d-late --hz 144`: 143.9 updates/s; capped build: 60.2.

**Alternatives considered**:

- `--disable-frame-rate-limit --disable-gpu-vsync` (tried first, in the prototype numbers of R1):
  frames come as fast as the browser can make them, so a light page spins over 1 500
  `requestAnimationFrame` callbacks per second (probe: 598/s on the baseline, 1 519/s on the
  capped build). No monitor does that, and tracing that many tiny tasks distorted the result
  (15 updates/s measured on the capped build). Rejected.
- A real GPU: WSL2 exposes `/dev/dxg`, but headless Chromium gets no hardware WebGL from it (only
  SwiftShader or llvmpipe), so this is not available here.

## R4. Frame cap algorithm

**Decision**: A small pure "frame gate" decides, for each `requestAnimationFrame` callback time,
whether the journey updates in this frame. It keeps a cadence: a frame runs when at least
`interval - 2 ms` has passed since the last cadence point; the cadence point then advances by
one interval, or resets to now when it has fallen more than one interval behind. The interval
is 1000/60 ms in high quality and 1000/30 ms in low quality.

**Evidence** (simulation with ±1 ms jitter, 10 s):

| Display | 60 | 75 | 90 | 120 | 144 | 165 | 240 | 50 | 30 Hz |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cap 60, gate kept cadence | 60 | 60 | 60 | 60 | 60 | 60 | 60 | 50 | 30 |
| cap 60, naive "at least interval-2 ms since last run" | 60 | 38.5 | 45 | 60 | 50.6 | 55 | 60 | 50 | 30 |
| cap 30, gate kept cadence | 30 | 30 | 30 | 30 | 30 | 30 | 30 | 30 | 30 |

**Rationale**: the naive rule wastes up to a third of the budget on 75/90/144 Hz displays; keeping
the cadence reaches exactly the cap at every rate and never drops a frame on a 60 Hz display
with normal jitter (FR-003).

**Where**: in the journey ticker (`apps/web/src/app/ticker.ts`), which drives every per-frame map
update (Santa, path, gifts, refreshments, day and night, follow camera and the 3D figure's
repaint). MapLibre redraws on its own only when something changed (data, camera, fades), so
gating the ticker gates the journey's map redraws, while the visitor's gestures (MapLibre's own
handlers) stay at the display rate (FR-004). The visibility return (`safeCompute(true)`) bypasses
the gate (FR-006). MapView tells the ticker the cap from the quality monitor (60 or 30). The
snowfall's own loop uses the same gate at 60 (FR-005).

**Quality monitor**: it measures the intervals between journey frames. Capped at 60 on a fast
display, the intervals are 13.9 to 20.8 ms (median about 16.7): healthy. Capped at 30 in low
quality the verdict is already one-way, and its 33 ms median is below the 41.7 ms (24 fps)
threshold anyway.

## R5. Path updates without rebuilding the flown part

**Decision**: Split the flown path into two lines: the **flown legs** (home through the last
visited stop) and the **current leg** (from the last visited stop to Santa). Each has its own
source and layers (lights pattern and glow). The flown legs change only when a leg ends, the
view changes, the path step changes (quality) or time jumps; the current leg keeps the existing
4-per-second rate and is short. A new pure core function returns both parts from one
computation so they share the longitude unwrapping and join exactly. The glow sources are only
updated while the glow is visible (Ježíšek); switching to Ježíšek forces a full redraw. Each
glow layer gets its own day/night gradient from its own part.

**Rationale**: removes the repeated re-index and copy of a line of thousands of points (and the
hidden glow's copy) while drawing the same line. Visual cost: the lights pattern restarts at the
junction and the line has a join there; both are sub-pixel to a few pixels at one point
(accepted: near-identical, owner decision). The glow gradient is computed per part from the same
daylight function, so it stays continuous at the junction.

**Alternatives considered**:

- `GeoJSONSource.updateData` with one feature per leg: avoids copying, but per-feature
  `line-progress` breaks the glow's single gradient, and the worker still re-indexes the source.
- A single full-route line revealed with `line-gradient` on `line-progress`: needs
  `lineMetrics`, which stretches the lights' `line-pattern` into streaks (feature 015 finding),
  and cannot hide the unflown part of a pattern layer.
- Lowering the update rate: changes how the path follows Santa (FR-007).

## R6. Moving Santa's marker without per-frame map data

**Decision**: Draw the flat marker as a MapLibre `Marker` (a DOM element holding the same SVG
picture) instead of a symbol layer on a GeoJSON source. Each journey frame sets its position,
rotation and opacity directly; no data goes to the workers. Options: `rotationAlignment: 'map'`
and `pitchAlignment: 'map'` (as `icon-rotation-alignment: 'map'` did), `opacityWhenCovered: '0'`
on the globe so it disappears behind the planet, `pointer-events: none` so it never catches
clicks. Size follows the old `icon-size` (0.8 at zoom 1 to 1.2 at zoom 6 of a 32 px picture)
and is updated on zoom; opacity follows the old night dimming (75 % floor). The picture follows
the gift-bringer; visibility follows the existing rule (hidden while the 3D figure is shown).

**Rationale**: a DOM transform per frame costs microseconds, while the symbol path costs a worker
load, four tile reloads and 12 MB/s of icon copies. MapLibre markers support globe projection,
occlusion and map alignment.

**Visual differences** (accepted as near-identical): the marker is drawn above the map canvas,
so it is above the refreshment helper and badge instead of below them (they sit beside the
marker, so they rarely overlap), and it is no longer listed in the style's layer order. The
refreshment overlay still updates through map data while it is shown (only during
refreshments).

**Alternatives considered**: a WebGL custom layer drawing a textured quad (exact layering, but a
new renderer for both projections); `updateData` on the same source (still reloads tiles and
re-sends icons).

## R7. Order and keep rule

**Decision**: Implement and measure in the order cap, path, marker (spec Clarifications). Each
change is measured with `--runs 5` on the build with and without it; a change is kept only if
the median total drops by at least 10 % in its target scenario (cap: 2D late, `--hz 144`; path: 3D late and 2D late; marker: 2D late) and the e2e suite passes. Results go into
[results.md](results.md).
