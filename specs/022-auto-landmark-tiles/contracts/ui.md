# Contract: UI (Automatic Landmark Tiles)

## Button `data-testid="auto-landmarks-button"`

In `.follow-controls`, after the snowfall button. Rendered only with `view === '3d'` outside the phone
layout. `aria-label="Automatic landmark tiles"`, `aria-pressed` = on, `title` "Automatic landmark
tiles on" / "... off"; crossed out and dimmed when off.

## Tile `data-testid="landmark-card"`

- `data-origin` = `visitor` | `auto` | `kept`; class `auto` for `auto` and `kept`.
- `auto`: `role="region"`, no focus change. Otherwise `role="dialog"`, close button focused, as today.
- Name in both cases: `Landmark: <name>`.

## Highlight

- Layers `geo-landmark-pulse`, `geo-landmark-ring`, `geo-landmark-highlight` (bottom to top) on the
  source `geo-landmark-highlight`, with at most one point with `id`, `name`, `icon`; placed above
  the night shading and below the journey layers.
- `data-highlight="<landmark id>"` on the map container while a landmark is highlighted.

## Debug hook (tests)

`window.__SANTA_GEO__.ring(): { id, pulsing } | null`: the ring as drawn.

`window.__SANTA_GEO__.layerOrder(): string[]`: the style's drawing order now.

`window.__SANTA_GEO__.landmarksInView(): { id, fit, distanceKm }[]`: the tour's view of the map now.

## Preferences

`santa-observer:prefs:v1` gains `autoLandmarks: boolean`.
