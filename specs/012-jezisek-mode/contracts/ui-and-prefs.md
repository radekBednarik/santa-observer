# Contract: UI, Preferences and Test Hooks (Ježíšek Mode)

## Core API additions (`@santa/core`)

```ts
export type Bringer = 'santa' | 'jezisek';
export const BRINGERS: readonly Bringer[]; // ['santa', 'jezisek']
export const BETHLEHEM: GeoPoint;
export const JEZISEK_SHIFT_MINUTES = 360;
export function bringerRoute(route: Route, bringer: Bringer): Route;
// ViewPreferences gains `bringer: Bringer`.
// createPreviewClock options gain `atUtc?: number; speed?: PreviewSpeed; paused?: boolean`.
```

## Preferences (localStorage `santa-observer:prefs:v1`)

The `bringer` value is `"santa"` or `"jezisek"`. If it is missing or anything else, the app
uses `"santa"`. All other fields are unchanged.

## Gift-bringer switch

- `role="radiogroup"`, `aria-label="Gift-bringer"`, `data-testid="bringer-toggle"`.
- Options: `role="radio"`, `aria-checked`, `data-testid="bringer-santa"` / `"bringer-jezisek"`,
  with the visible labels "Santa" / "Ježíšek".
- Clicking an option or pressing Space or Enter on it selects it. The arrow keys move the
  selection.
- Shown in the map controls and in the status view.

## Texts (visible)

| Place | Santa | Ježíšek |
| --- | --- | --- |
| Countdown headline | Santa is getting ready at the North Pole | Ježíšek is getting ready in Bethlehem |
| Summary headline | Santa is back home at the North Pole | Ježíšek is back home in Bethlehem |
| Follow button | Follow Santa | Follow Ježíšek |
| Chase button (name) | Behind Santa | Behind Ježíšek |
| Stop details | Santa visited at / arrives at | Ježíšek visited at / arrives at |
| Sound button | Sleigh bells on/off | Bell on/off |
| About | (unchanged) + bell credit | + "Ježíšek is the Czech Christmas gift-bringer, the Christ Child, who brings gifts on Christmas Eve evening." |

## Test hooks

- `document.documentElement.dataset.bringer` and the map container's `data-bringer`:
  `santa | jezisek`.
- `window.__SANTA_BRINGER__`: the active bringer.
- `window.__SANTA_STATE__`: unchanged shape and always the active bringer's state.
- `window.__SANTA_MODEL_PARTS__`: the parts of the figure shown (Ježíšek: `child`, `robe`,
  `halo`, `cloud`, `angel-left`, `angel-right`, `glow`).
- Map container `data-trail`: `lights | stardust`, plus the existing `data-lights-step` /
  `data-lights-still` for the active trail animation.
- `window.__SANTA_AUDIO__`: gains `voice: 'sleigh' | 'little-bell'` and `strikes` (little-bell
  copies started).
