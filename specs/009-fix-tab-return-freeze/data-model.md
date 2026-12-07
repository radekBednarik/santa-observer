# Data Model: Rendering Quality Verdict

In-memory state of the quality monitor (`apps/web/src/map/quality.ts`); nothing is stored.

| Field | Meaning |
|-------|---------|
| `reducedMotion` | Visitor's reduced-motion preference (follows the media query). |
| `slow` | Frames were slow for a whole judged window. |
| `warmedUp` | The unjudged warm-up window has passed since load or the last return. |
| `windowStart`, `lastFrame`, `intervals` | The current measuring window. |

`quality = reducedMotion || slow ? 'low' : 'high'`

## Transitions

| Event | Effect |
|-------|--------|
| Page load | `slow = false`, `warmedUp = false`, window empty. |
| Frame, window full, not warmed up | `warmedUp = true`, restart window (not judged). |
| Frame, window full, warmed up, median interval > 1000/24 ms | `slow = true` (stays while visible). |
| Gap > 5 s between frames | Restart window (not counted). |
| Page hidden (`pause`) | Restart window empty. |
| Page visible again (`resume`, new) | `slow = false`, `warmedUp = false`, restart window empty; listeners notified if quality changed. |
| Reduced-motion preference change | `reducedMotion` updated; listeners notified if quality changed. |
