# Data Model: Sleigh Bells Instead of Carols, and a Favicon

Client-side only; nothing is persisted except the unchanged sound preference.

## BellMode

`'trot' | 'idle' | 'silent'`, derived each frame:

| Play policy (specs/007 `shouldPlay`) | Journey phase | Mode |
| --- | --- | --- |
| false | any | silent |
| true | `in-flight` | trot |
| true | `at-stop` | idle |

Transitions are immediate; the scheduler replans from the audio clock's "now" on every change.

## Shake

| Field | Type | Rule |
| --- | --- | --- |
| time | seconds on the audio clock | >= now (clamped) |
| gain | 0..1 | trot: accent (1.0 / 0.72) x (1 ± 0.08); idle: 0.3-0.45 |
| rate | playback rate | trot 0.96-1.04; idle 0.94-1.02 |

## Rng

Seeded mulberry32: `next(): number` in [0, 1). Same seed, same sequence.

## BellPlayerState (replaces CarolPlayerState)

| Field | Meaning |
| --- | --- |
| supported | Web Audio exists and the sample did not fail |
| unlocked | first gesture seen, graph created |
| ready | context running |
| loaded | sample decoded |
| playing | asked to play and not failed |
| mode | current BellMode |
| shakes | shakes scheduled so far |
| failed | sample failed to load or decode: silent until reload |

## AudioCredit (replaces CarolCredit)

`{ file, url, title, author, sourceUrl, licence: 'CC0 1.0' | 'Public domain', changes }`; one entry.

## Sound preference

Unchanged store field `sound: boolean` (default true, persisted under the same key).
