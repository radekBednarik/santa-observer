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

- Layer `geo-landmark-highlight`, source of the same name, at most one point with `id`, `name`,
  `icon`; placed right above the other `geo-*` layers.
- Ring: `.landmark-ring`, `data-testid="landmark-ring"`, `aria-hidden`, no pointer events.
- `data-highlight="<landmark id>"` on the map container while a landmark is highlighted.

## Debug hook (tests)

`window.__SANTA_GEO__.landmarksInView(): { id, fit, distanceKm }[]`: the tour's view of the map now.

## Preferences

`santa-observer:prefs:v1` gains `autoLandmarks: boolean`.
