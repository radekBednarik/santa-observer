# Research: Funny Encounters on the Way

## R1 Where encounters live

- **Decision**: An optional `encounters` array in `route.json` (like `refreshments`), each
  `{ id, kind, leg, at, durationSeconds: 120, caption, place }`. `at` is the **time** fraction of the
  leg's flight at which it starts (like an air drop). Ježíšek uses the same entries; his
  `scheduleShiftMinutes` shifts the times.
- **Rationale**: Constitution I wants versioned data; reuses route parsing, caching and the bringer
  shift for free; identical for every viewer.
- **Alternatives**: runtime seeded PRNG (harder to validate "each kind once", data drift between
  versions); per-bringer lists (needless: the shift already gives Ježíšek his own clock).

## R2 Seeded planner

- **Decision**: Targets at 1 h, 3 h, 5 h ... after departure (halfway between the refreshment
  targets) plus a seeded jitter of ±20 min, and a slot never starts more than 2 h 30 min after the previous
  one (SC-004) (mulberry32, fixed seed in the script). For each target,
  collect candidate start times on every leg whose flight is long enough (encounter + 2 × 60 s
  margin inside the flight) and whose window keeps ≥ 10 min from any refreshment. Kinds come from a
  seeded "bag": a shuffled list of all seven, refilled when empty, never starting a refill with the
  last kind used. A slot takes the first bag kind whose theme fits a candidate near the target
  (within ±45 min); if none fits, the first kind without a theme. The planner fails (throws) if any
  kind is missing at the end.
- **Themes**: `ufo` over a desert region (`regionType: 'desert'`) or the Great Basin if one is on
  a candidate, else anywhere; `stork` and `geese` need land at the encounter's midpoint (land spans);
  `jets` need land (an air force base nearby); others anywhere.
- **Captions**: the planner assigns caption variant indices round-robin per kind so repeats read
  differently.
- **Place**: baked into the data at generation with `flyoverText` from `places.json` at the
  encounter midpoint (fallback: next stop's country). No runtime lookup for the log.

## R3 Phases and poses

- **Decision**: Phases `arrive` 30 s, `act` 60 s, `leave` 30 s. Pure pose functions per kind in
  `encounterPose.ts` return offsets in team space (+Z forward, +Y up, +X left, team one unit long)
  and small per-kind parameters (beam on, portal radius, balloon caught). Reduced motion (`still`):
  the act pose for the whole encounter, no flapping or spinning.
- **Figures** (procedural three.js, built on first use, flat-shaded low poly):
  - jets: 3 grey delta-wing jets, left, right and behind-above; act: formation; red/green trails
    as thin stretched cones; leave: peel off up and out.
  - UFO: saucer (flattened sphere + dome + ring of lights), act: hover above-right, light cone
    beam on the sleigh.
  - parallel: portal ring (torus, shimmering emissive), the other gift-bringer as a see-through
    copy (opacity 0.45, bluish tint) flying alongside: Santa journey → a built Ježíšek figure;
    Ježíšek journey → a clone of the Santa team (`cloneSkinned`), not galloping.
  - stork: white body, black wingtips, orange beak and legs, bundle hanging from the beak.
  - station: truss with 4 solar panels, high above (y ≈ 3), crossing from horizon to horizon;
    blinking light during act.
  - geese: 7 small grey-brown birds in a V ahead of the team.
  - balloons: 5 coloured spheres with strings drifting past; during act one moves to the driver's
    hands (caught).
- **Rationale**: the air-drop helper shows team-space figures share the sleigh's placement, scale,
  lighting and hide-behind-planet logic at no extra cost.

## R4 2D view

- **Decision**: One more source/layer pair `encounter-overlay` / `encounter-visitor` (symbol,
  icon-offset beside the gift-bringer, `icon-allow-overlap`, not interactive), SVG pictures
  `encounter-<kind>` registered like the refreshment icons. Hidden outside encounters.

## R5 Camera close-up

- **Decision**: Generalise `refreshmentZoom` to take `current: { key: string; endUtc: number } |
null`; `follow.ts` passes the refreshment (key `r<index>`) or the encounter (key `e<index>`).
  Same two levels, same cancel rule.

## R6 Sound

- **Decision**: `encounterSounds.ts`: `encounterCues` fires one cue when an encounter's `act`
  phase begins (live steps only, ≤ 2 s, like refreshment cues) and a synth plays a 1.5 to 3 s
  kind sound through the shared bell context: jets = filtered noise whoosh, UFO = sine with
  vibrato sweeping, parallel = rising shimmer of detuned sines, stork = wooden clacks, station =
  three beeps, geese = nasal honks (square wave bursts), balloons = squeak then pop.

## R7 Panel without growing

- **Decision**: The headline shows the caption during an encounter (≤ 60 chars). An
  "Encounters" fact (button) shows `"<n>"` and, if one is coming, `" · next in <countdown>"`. In the
  two-column layout it fills the free tenth cell. The wide phone sheet (full width anyway) takes
  four columns. The short-desktop panel keeps its 32 rem and three columns: there the mug count
  and the Encounters fact share one cell, stacked. Verified by the layout e2e specs.
- **Rejected**: widening the short-desktop panel to four columns (tried: the panel then reached the
  map centre at 1280x720 and caught wheel zooms, and pushed the automatic landmark tiles aside);
  merging cells by renaming facts (breaks the specs/016 test surface); a chip in the headline row
  (the headline wraps on long stand names).

## R8 Log dialog

- **Decision**: A `<dialog>` like About: title "Encounters", list newest first, each item: kind
  title (e.g. "Fighter jet escort"), caption, place, time `HH:MM` in the viewer's local time.
  Empty state: "Nothing odd yet. Keep watching the skies!"

## R9 Measured cost (T026, SC-005)

Side-by-side `vite preview` builds, `pnpm --filter @santa/web perf --scenario 3d-encounter,3d-early
--width 1280 --height 720 --runs 1`, alternated (medians, processor ms per second, headless
Chromium):

| Scenario | main | this branch | branch without the encounter close-up |
| --- | --- | --- | --- |
| 3d-early (no encounter) | 138 | 146 (within run-to-run noise) | |
| 3d-encounter (jets act) | 141 / 151 | 181 | 165 |

The figures cost about 10 to 15 ms/s while shown (2 minutes in every 2 hours, nothing in
between). Most of the rest is the camera close-up loading closer map tiles (worker time doubles),
the same price the specs/016 refreshment close-up already pays; the close-up was asked for in the
interview. Frame rate in software rendering: 25.5 fps on main, 23.5 during an encounter.
