# Data Model: Render CPU Budget

No stored data changes. The feature adds in-memory structures only.

## Frame gate

Decides per animation frame whether the journey updates (research R4).

| Field | Meaning |
|---|---|
| `intervalMs` | 1000/60 in high quality, 1000/30 in low quality; changeable at any time |
| `toleranceMs` | 2 ms: a frame up to this early still counts (display jitter) |
| `cadenceMs` | the last cadence point (undefined until the first frame) |

Rules:

- `shouldRun(now)` is true when there is no cadence point yet, or `now - cadence >= interval -
  tolerance`. When true, the cadence advances by one interval, or becomes `now` if it is more
  than one interval behind.
- `reset()` forgets the cadence (the next frame runs). Used when the page becomes visible again.
- Changing the interval keeps the cadence point.

## Travelled path parts

Pure output of the core (research R5).

| Field | Meaning |
|---|---|
| `flown` | `LngLat[]`: home through the last completed leg's end (the whole path once returned) |
| `head` | `LngLat[]`: the last point of `flown` followed by the current leg up to Santa; only that point when Santa is not flying |
| `completedLegs` | number of completed legs: with the step, projection and year, the key for redrawing `flown` |

Invariants:

- `flown` followed by `head` without its first point equals `travelledPath(...)` for the same
  inputs (same points, same unwrapped longitudes, same polar alignment).
- `head[0]` equals `flown.at(-1)`.

## Journey map layers

| Source | Layers | Updated |
|---|---|---|
| `travelled` | `travelled` (lights or stardust pattern) | when `completedLegs`, step, projection or year changes, or on invalidate |
| `travelled-head` (new) | `travelled-head` (same paint) | with the existing path rate (leg change, at most 4/s) |
| `travelled-glow` | `travelled-glow` (gradient) | like `travelled`, and only while the glow is visible |
| `travelled-glow-head` (new) | `travelled-glow-head` (gradient) | like `travelled-head`, only while the glow is visible |
| `santa` (removed) | `santa` symbol layer (removed) | replaced by the Santa marker element |

Each glow layer's gradient is computed from its own part on every daylight tick and when its part
changes.

## Santa marker element

| Property | Source |
|---|---|
| position | Santa's position, latitude clamped in 2D (as `santaFeature`) |
| rotation | heading in degrees, aligned to the map |
| picture | sleigh or Ježíšek SVG, per gift-bringer |
| size | 32 px times 0.8 (zoom 1) to 1.2 (zoom 6), linear, clamped outside |
| opacity | 0.75 + 0.25 x daylight at Santa's true position (1 without a sun) |
| shown | as the old layer's visibility (hidden while the 3D figure is shown) |
