# Contract: Audio Debug State, Buttons and Headers

## Buttons

| Test id | Accessible name | Tooltip | Pressed |
| --- | --- | --- | --- |
| `music-button` | Music | Music on / Music off | `music` |
| `sound-button` | Bells and effects | "Sleigh bells and effects on/off", "Bell and effects on/off" | `sound` |

Both are absent when the browser has no Web Audio.

## `window.__SANTA_AUDIO__`

Kept: `supported`, `unlocked`, `enabled`, `playing`, `loaded`, `mode`, `loops` (sleigh clip copies),
`voice`, `strikes`, `gain`, `targetGain` (distance gain), `distanceKm`, `drone`, `sips`,
`encounterSounds`. `gain` is now the bells' own gain.

Added: `music: { enabled, status, track, started }`: the preference, the player state (data-model.md),
the current file name or null, and the number of tracks started.

## Headers (Pi and Cloudflare)

The CSP gains `media-src 'self' blob:` directly after `font-src 'self'`.
