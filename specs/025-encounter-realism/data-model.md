# Data Model: Believable Encounters and a Real Close-Up

No stored data changes. Runtime values:

## CloseUpView (follow controller → 3D layer)

| Field           | Meaning                                                              |
| --------------- | -------------------------------------------------------------------- |
| `scene`         | Which scene: encounter kind, `pit-stop` or `air-drop`, and bringer   |
| `amount`        | Enlargement 0..1, eased; 0 means the usual size and aim              |
| `handZoom` | Zoom levels the viewer added by hand since taking over the camera; 0 before |

Transitions: off → easing in (event starts while following on the globe, ≥ 15 s left, no reduced
motion) → held → easing out (event over, following off, or 2D) → off. Viewer input ends only the
automatic zoom. While easing out the scene stays the one that ended.

## Scene framing

| Field   | Meaning                                                        |
| ------- | -------------------------------------------------------------- |
| `share` | Team length as a fraction of the shorter screen side           |
| `focus` | Middle of the scene in team space (+X left, +Y up, +Z forward) |

## FigurePose (encounterPose.ts), added field

`scale`: 1 except for the parallel visitor (grows out of the portal).

## WingBeat (bendyWing.ts)

`phase` (radians), `strength` (0 gliding .. 1 beating), `amplitude`, `lag`, `fold`, `rest` (slope of
the held wing). `wingSlope(beat, s)` gives the slope at span fraction `s`.

## Smoke ring

Position in team space, radius, alpha; from the wingtip's pose `age` seconds ago.
