# Data Model: First-Visit Guide

## GuideSituation (input to `buildGuide`)

| Field | Type | Source |
| --- | --- | --- |
| `bringer` | `'santa' \| 'jezisek'` | store `bringer` |
| `pointer` | `'touch' \| 'mouse'` | `(pointer: coarse)` media query |
| `phase` | `'before' \| 'live' \| 'after' \| 'unknown'` | store `snapshot.phase` (R6) |
| `preview` | `boolean` | store `mode === 'preview'` |
| `mapView` | `boolean` | store `webgl2Supported === true` (false = text-only view) |
| `globe` | `boolean` | `mapView` and store `globeSupported` |
| `audio` | `boolean` | `isAudioSupported()` |

## GuidePage (output)

| Field | Type | Rule |
| --- | --- | --- |
| `id` | `'welcome' \| 'map' \| 'follow' \| 'location' \| 'settings' \| 'preview'` | fixed order |
| `title` | `string` | page heading |
| `items` | `readonly string[]` | 1..7 entries; a page with 0 items is dropped |

Validation: at most 6 pages, at most 7 items each (SC-003); no item names the other
gift-bringer (FR-013).

## Remembered guide version

- Key `santa-observer:guide:v`; value decimal text of a positive integer.
- `GUIDE_VERSION = 1`.
- Transitions: unseen (missing / invalid / older) → (any close) → seen (`GUIDE_VERSION`).

## Store additions

| Field | Type | Notes |
| --- | --- | --- |
| `guideOpen` | `boolean` | dialog shown |
| `guideTrigger` | `'auto' \| 'button' \| null` | how it was opened (focus return) |
| `openGuide(trigger)` | action | sets both |
| `closeGuide()` | action | `guideOpen = false` |

Not persisted with view preferences.
