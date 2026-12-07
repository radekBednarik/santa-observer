# Data Model: Festive Enhancements

All entities are display-only (FR-029). Nothing is added to route data or the journey state.

## ViewPreferences (packages/santa-core, extended)

| Field  | Type    | First visit | Missing/invalid in saved prefs                    |
| ------ | ------- | ----------- | ------------------------------------------------- |
| `snow` | boolean | `true`      | `true` (FR-026: earlier visitors get snowfall on) |

Serialized with the other fields. All existing fields unchanged.

## App store (apps/web)

| Field                 | Type              | Notes                                                           |
| --------------------- | ----------------- | --------------------------------------------------------------- |
| `snow`                | boolean           | the visitor's switch; persisted                                 |
| `renderQuality`       | `'high' \| 'low'` | mirrored from MapView's quality monitor; `'high'` without a map |
| `setSnow(on)`         | action            | persists                                                        |
| `setRenderQuality(q)` | action            | not persisted                                                   |

Derived: `snowActive = snow && !reducedMotion && renderQuality === 'high'`.

## GiftColour

`giftColourIndex(stopIndex) = stopIndex mod 6`; colours: red, green, blue, gold, purple, white
(same paper palette as the falling gifts, `WRAPPING`). Ribbon: gold on all but gold paper
(red ribbon) and white paper (red ribbon).

## Flat gift visibility

`flatGiftsVisible(presentation, view) = santaIconVisible(presentation, view)`: shown in 2D, and
in 3D until the 3D layer is `ready` (or for good when it `failed`).

## PopTracker

State: `visitedCount`, list of running pops `{ stopIndex, startMs }` (≤ 3).

| Input                                                                         | Effect                                                           |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `update(visited, nowMs, animate)` with `visited` rising by 1..3 and `animate` | start pops for the new stops (oldest dropped if more than 3 run) |
| rise by more than 3                                                           | jump: no pops                                                    |
| `visited` falling                                                             | drop pops for stops ≥ `visited`                                  |
| `animate = false`                                                             | no new pops                                                      |
| pop older than 700 ms                                                         | ends                                                             |

`scale(stopIndex, nowMs)`: 1 if not popping; else overshoot curve `0 → 1.35 (at 45%) → 1`.

## VisitedGiftInstance (3D)

Per stop `i`: `{ lng, lat, colour }` fixed; per frame a 4×4 clip matrix or "hidden" (not
visited, behind the horizon). Size in CSS px: `max(6, 0.1 × sizePx(zoom, viewport)) × pop
scale`, at the depth of the map centre; gifts nearer the camera than that are shrunk by their
clip-depth ratio so perspective never draws one larger than the sleigh. Each stands on the
surface (box base at altitude 0).

## LightFrame

`lightsFrame(step: number, still: boolean) → { width: 96, height: 40, data: Uint8Array }`
(RGBA, pixel ratio 2). 4 bulbs at x = 12, 36, 60, 84 (logical ×2), colours in order red,
green, gold, blue. Brightness of bulb `b` at step `s`: chase – bulb `(s mod 4)` and the one
behind it brightest – times a twinkle factor from a fixed table; `still` → every bulb full.
Step advances every 250 ms in high quality.

## Snowflake

`{ x, y, r, speed, sway, phase, alpha }` in CSS px; seeded `mulberry32`. Count 80 (40 if
width < 600). Speed such that `height / speed` ∈ [8 s, 16 s]. Leaving the bottom wraps to the
top at a new x.

## SleighAnchors (team space)

| Anchor     | Meaning                                                         |
| ---------- | --------------------------------------------------------------- |
| `benchTop` | top of Santa's seat                                             |
| `hands`    | left/right hand positions (rein starts)                         |
| `harness`  | left/right harness points at the rear reindeer pair (rein ends) |
| `sackTop`  | top of the sack: release point of falling gifts                 |

Invariants (tested): `santa` hip y ≥ `benchTop.y`; hands z > sack z; harness z > hands z;
sack centre z < Santa's z; all parts within the sleigh's length band.
