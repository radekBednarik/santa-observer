# Data Model: Floating Home (014)

All entities are in-memory values computed per frame; nothing is stored.

## HomeFrame (`home/homeFrame.ts`)

| Field | Type | Rule |
|-------|------|------|
| `lng`, `lat` | number | the bringer route's departure position (= `route.home`) |
| `headingDeg` | number | heading of the flight pose at the departure instant |

`homeFrame(route, departureUtc)` = position/heading of `getJourneyState(route, seasonYear(dep), dep - 1)`.

## HomePhase (`home/homePhase.ts`)

`{ kind: 'parked' | 'leaving' | 'away' | 'landing'; progress: number }`, `ROLL_OUT_MS = 12_000`.

| Instant `t` | kind | progress |
|-------------|------|----------|
| `t < dep - 12 s` | parked | 0 |
| `dep - 12 s ≤ t < dep` | leaving | `(t - (dep - 12 s)) / 12 s` |
| `dep ≤ t < ret` | away | 0 |
| `ret ≤ t < ret + 12 s` | landing | `(t - ret) / 12 s` |
| `t ≥ ret + 12 s` | parked | 0 |

Reduced motion: leaving → parked, landing → parked. `progress` is clamped to [0, 1).

## HomeLayout (`home/homeLayout.ts`)

Home-frame coordinates in team units (+Z forward along the departure heading, +X left, +Y up;
origin = flight pose at departure).

| Field | Meaning |
|-------|---------|
| `kind` | `'santa' \| 'jezisek'` |
| `island` | `{ centre: Triple, radius, top }` – top surface height above origin (> 0), centre at `z = -radius` |
| `yard` | carrier pose where the team lines up before lift-off (on the island top) |
| `garage` (santa) | footprint and the sleigh's parked pose inside |
| `stalls` (santa) | 9 parked reindeer poses (index as `teamLayout().reindeer`) |
| `house`, `tree`, `chimney` (santa) | footprints; chimney top for smoke |
| `elfLoops` (santa) | 3 loop centres and radii on the island top |
| `stable` (jezisek) | footprint; `figureRest` carrier pose inside; `angelRest` left/right offsets; `star` position |

Invariants (tested): every building and parked pose lies on the island top (inside `radius`); the
garage interior holds the sleigh's length; no two stalls overlap; the yard pose keeps the whole
team on the island; the home point (origin) is at the island's front edge.

## Choreography (`home/choreography.ts`)

`choreography(layout, phase, returnYawRad) → HomePose`

| Field | Meaning |
|-------|---------|
| `carrier` | `{ position: Triple; yawRad }` of the whole team/figure in the home frame |
| `parts` | santa: `sleigh` and `reindeer[9]` poses relative to the carrier (`position`, `yawRad`, `walking`); jezisek: `angels[2]` offsets and `wingsFolded` (0..1) |
| `doors` | 0 closed .. 1 open |
| `teamAtHome` | true unless `away` (team drawn in the home frame) |

Rules (tested): `leaving(0)` = parked; `leaving(→1)` → carrier identity and parts = flight layout;
`landing(0)` = the flight pose facing `returnYawRad`; the team turns to face the buildings (yaw π)
during the first part of the glide, flies forward onto the yard, then the sleigh and reindeer walk
in head first and turn round in the garage and stalls, so `landing(→1)` = parked (same home-frame
poses); the carrier's height never drops below the flight pose before reaching it;
progress-monotonic distance to the flight pose during the glide; away → `teamAtHome = false`.

## Ambient (`home/homeAnimation.ts`)

`smokePuff(tS, i, still)`, `bulbGlow(tS, i, still)`, `elfPose(tS, i, layout, still)`,
`idleSway(tS, i, still)` – bounded, periodic, constant when `still`.

## HomeFrameInfo (frame report)

`{ shown: boolean; bringer: Bringer; kind: HomePhase['kind']; progress: number }` → see
contracts/home-ui.md.
