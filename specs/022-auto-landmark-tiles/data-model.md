# Data Model: Automatic Landmark Tiles

## Saved view preferences (`@santa/core`)

| Field           | Type    | Default | Missing or invalid |
| --------------- | ------- | ------- | ------------------ |
| `autoLandmarks` | boolean | `true`  | `true`             |

## App state (store)

| Field              | Type                              | Meaning                                                        |
| ------------------ | --------------------------------- | -------------------------------------------------------------- |
| `autoLandmarks`    | boolean                           | the switch; persisted                                          |
| `selectedLandmark` | string or null                    | existing: the open tile's landmark                             |
| `landmarkOrigin`   | `'visitor'` / `'auto'` / `'kept'` | who opened it (research R4); meaningless while nothing is open |

Transitions:

- `selectLandmark(id)`: `kept` when the same landmark is open as `auto` (or already `kept`), else
  `visitor`. `selectLandmark(null)` closes.
- `showAutoLandmark(id)`: opens as `auto`; ignored while a stop, stand, My location or a landmark that
  is not `auto` is open. `showAutoLandmark(null)`: closes only an `auto` tile.
- `setAutoLandmarks(false)`: also closes an `auto` tile.

## Tour state (in memory, one per map)

| Field                | Meaning                                                                               |
| -------------------- | ------------------------------------------------------------------------------------- |
| `current`            | landmark the tour shows now, or null                                                  |
| `elapsed`            | time it has been shown, not counting holds                                            |
| `shown`              | landmark id to the order it was last shown in, since it came into view                |
| `closed`             | landmarks the visitor closed, since they came into view                               |
| `pause`, `waitUntil` | the visitor closed something; end of the 3 s pause after the visitor closed something |

The visitor's closes are reported as they happen (`closedByVisitor`), not worked out between steps.

Step input: `nowMs`, `active` (switched on, following on the globe, journey underway, ...), `hold` (`none`, `reading`, `blocked`), `inView`
(`id`, `distanceKm`, `fit`), `open` (`landmark`, `origin`, `other`).

Rules, in order:

1. Not `active`: close an automatic tile, keep the history. Switching the feature off forgets everything
   (`reset`).
2. `blocked` (a dialog is open, the page is hidden): no change, time stands still.
3. Forget `shown` and `closed` of landmarks no longer in view.
4. Something of the visitor's is open: no change.
5. The visitor closed something: wait 3 s; if it was a landmark, it is in `closed`.
6. Current landmark still `good` or `edge`: after 10 s (not counting `reading`) go to the next
   candidate; with no other candidate it stays.
7. Current landmark not visible any more: next candidate at once, or close.
8. Nothing open and no wait: open the next candidate.

Candidate: `good`, not `closed`, not `current`. Order: never shown first, nearest first; then the one
shown longest ago.
