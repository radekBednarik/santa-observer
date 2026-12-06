# Contract: Camera Controls and UI

## Controls (DOM)

| Element | Test id | Shown when | Semantics |
| --- | --- | --- | --- |
| Follow Santa | `follow-button` | as today | `button`, `aria-pressed` |
| Behind Santa | `chase-button` | the globe is the shown view (`data-view="3d"`) | `button`, `aria-pressed`, label "Behind Santa" |
| Compass | `compass-button` | the globe is the shown view | `button`, `aria-label="Reset view to north"`, needle rotated by `-bearing`; top right on large screens (only the stop card, drawn above it, goes there), right of the third row on phones |

Both new controls are keyboard operable (native buttons) and meet the app's 44 px touch target.

## Map container data attributes (tests and debugging)

Existing: `data-view`, `data-quality`, `data-journey-ready`, `data-next-stop`, `window.__SANTA_MAP_PITCH__`,
`window.__SANTA_RENDERED__`.

New: `window.__SANTA_MAP_BEARING__` (number, updated every frame and on view apply),
`window.__SANTA_MAP_CENTER__` (`[lon, lat]`, updated every frame) and
`window.__SANTA_HEADING__` (Santa's direction of travel in degrees, every frame), so e2e tests can check Santa
stays centred and the chosen angle is kept.

## Input mapping on the globe

| Input | Following off | Following on |
| --- | --- | --- |
| Left drag / one-finger drag | pan | orbit (turn + tilt) |
| Right drag, Ctrl + left drag | turn + tilt | turn + tilt |
| Two-finger twist / vertical drag | turn / tilt | turn / tilt |
| Wheel, pinch | zoom at pointer | zoom at centre |
| Double-click / double-tap | zoom in at pointer (MapLibre) | zoom in at centre (Shift: out) |
| Arrow keys | pan | orbit (±15° turn, ±10° tilt) |
| Shift + arrows | turn / tilt | turn / tilt |
| `+` / `-` | zoom | zoom |

Any of these keeps following on in 3D. In 2D, behaviour is unchanged: no turn or tilt, and any
pan/zoom/rotate input turns following off.

## Chase view

- Hand turn (any row with "turn") ends chase; following stays on.
- While chasing, orbit ignores horizontal movement below 3° of turn.
- Tilt and zoom keep chase on.
