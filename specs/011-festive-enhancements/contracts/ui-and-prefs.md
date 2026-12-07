# Contract: UI, Preferences and Test Hooks

## Stored preferences (`localStorage["santa-observer:prefs:v1"]`)

```json
{ "view": "3d", "follow": true, "basemap": "satellite", "chase": true, "sound": true, "snow": true }
```

`snow` is optional on read (missing → `true`), always written.

## Controls

| Control          | Where                                     | Accessible name | State                                                                                                |
| ---------------- | ----------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| Snowflake button | map controls (next to Sound); status view | "Snowfall"      | `aria-pressed` = visitor's switch; `title` "Snowfall on"/"Snowfall off"; `data-testid="snow-button"` |

## Map layers (MapLibre ids)

| Id               | Type                          | Source      | Purpose                             |
| ---------------- | ----------------------------- | ----------- | ----------------------------------- |
| `travelled-glow` | line                          | `travelled` | soft glow under the lights          |
| `travelled`      | line (`line-pattern: lights`) | `travelled` | Christmas-lights string             |
| `visited-gifts`  | symbol                        | `stops`     | flat gift on visited stops          |
| `gift-pops`      | symbol                        | `gift-pops` | gifts while popping (2D / fallback) |

Images: `lights` (updated in place), `gift-0` … `gift-5`, `sleigh` (redrawn SVG).

## Test hooks (DOM data attributes / window)

| Hook                               | Values                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| map container `data-visited-gifts` | number of stops currently marked as visited gifts                                          |
| map container `data-flat-gifts`    | `visible` / `hidden`                                                                       |
| map container `data-lights-step`   | current light animation step (integer, changes in high quality only)                       |
| map container `data-lights-still`  | `true` when the lights are drawn still (low quality / reduced motion)                      |
| app root `data-snow`               | `on` (snow falling) / `off`                                                                |
| `window.__SANTA_MODEL_PARTS__`     | array of built part names, e.g. `["sleigh-body","runners","bench","santa","reins","sack"]` |
| `window.__SANTA_GIFTS_3D__`        | `{ shown: number }` visited 3D gifts drawn last frame                                      |
