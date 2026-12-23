# Data Model: Ambient Festive Music with Faint Bells

## ViewPreferences (packages/santa-core)

| Field | Type | First visit | Missing or invalid in saved data |
| --- | --- | --- | --- |
| `music` | boolean | `true` | the parsed `sound` value (FR-009) |

## MusicTrack (apps/web/src/audio/musicTracks.ts)

`file`, `url`, `title`, `author`, `sourceUrl` (https), `licence` ('CC BY 3.0' or 'CC BY 4.0'),
`licenceUrl`, `changes`.

## Music player

Two decks, each: element, gain node, loaded track. One is current.

| State | Meaning | Leaves when |
| --- | --- | --- |
| `idle` | nothing loaded | wanted and unlocked: `loading` |
| `loading` | current track downloading | loaded: `playing`, or `paused` if no longer wanted; all failed: `failed` |
| `playing` | current deck audible (an outgoing deck may be fading) | not wanted: `paused` |
| `paused` | position kept | wanted: `playing` |
| `failed` | a whole round failed | next time music is wanted again: `loading` |

`wanted` = music on, page visible.

## Bell pattern

Modes `flying`, `parked`, `silent`. Memory: end of the last bell, time of the next phrase. Input: audio
clock, mode, event (`arrival`, `departure` or none). Output: strikes `{ at, level }`.
