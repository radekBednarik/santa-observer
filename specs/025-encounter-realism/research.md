# Research: Believable Encounters and a Real Close-Up

## R1. Why the close-up looks like a zoom to the globe

- **Finding**: `sizePx` caps the team at 1/5 of the shorter side. From follow zoom 4 to 6 the ground
  grows 4x, the team from 141 to 180 px (1.3x) at 1440x900 and not at all on a phone (78 px). The
  camera also centres on the ground point, under and beside the visitors.
- **Decision**: a close-up _enlargement_ 0..1, eased by the same controller as the zoom, blends the
  drawn length from `sizePx` to `share x shorter side`, and the camera aim from the ground point to
  the scene's focus point.
- **Alternatives**: raising the cap for everyone (changes manual zooming, not reported); a real camera
  move to altitude (MapLibre's globe camera orbits the surface).

## R2. Zoom by hand while enlarged

- **Decision**: the enlarged length is multiplied by `2^(0.6 x hand zoom)`, clamped to 0.4..1.6, never
  below `sizePx`. The hand zoom counts from the moment the viewer took over the camera, so taking over
  in the middle of the easing causes no jump.
- **Rationale**: the same growth rate as `sizePx`, so the wheel feels as usual.

## R3. Aim at a point in the air

- A point `h` above the ground appears where the ground point `h x tan(pitch)` further along the camera
  bearing appears. The aim is the ground position moved by the focus point's horizontal offset (turned
  by the heading) plus that amount along the bearing; `tan` is capped at 60°.
- The px-to-degrees scale depends on the centre's latitude (`pxToGlobeUnits`), so the aim is iterated
  from the gift-bringer's latitude; three rounds settle well under a pixel.

## R4. Proportions

- **Finding**: Santa's head radius is 0.052 x 0.26 = 0.0135 team units; Ježíšek's is 0.042: 3.1x.
- **Decision**: one constant `VISITOR_RATIO = 0.35` (Ježíšek beside Santa) and its inverse 2.86 (Santa
  beside Ježíšek). Heads differ by 9 %, matching the size agreed in the interview.
- The visiting Santa today is the sleigh alone. The layer has already loaded the reindeer for either
  gift-bringer, so it lends clones: shared geometry, own skeletons, ghost materials, own mixers.

## R5. Scenes that fit

- Heading and bearing are arbitrary, so a scene fits when every figure lies within a sphere of radius
  `0.5 / share` team units about the focus. Slots move closer to the team where 35 % would not fit;
  the visiting Santa's scene is limited to about 28 %. A test measures the built figures.

## R6. Smoke trails

- **Decision**: per wingtip a tube of 24 rings. Ring `k` is the wingtip's position at `elapsed - age_k`
  moved back by `air speed x age_k`. Radius grows and alpha falls with age; a ripple tied to the moment
  of emission makes puffs that drift back. Pure in elapsed time: complete on opening mid-event.
- **Alternatives**: particles (state, or many draw calls); a moving texture on the cones (no bending);
  camera-facing ribbons (the layer draws with a clip-space camera, there is no camera position).

## R7. Wings

- **Decision**: a flat wing geometry authored along +X is bent on the CPU: slope `θ(s)` along the span,
  the centre line is its integral, normals turn with it. `θ` is a sine with a lag growing towards the
  tip, plus a fold on the upstroke. Birds lie in the XZ plane, angels in the XY plane: one function.
- **Rationale**: continuous curve without cracks; about 100 to 400 vertices per wing, only when shown.
- **Alternatives**: nested pivots (visible kinks), skinned mesh (heavier set-up), shader patch (fragile
  across three.js versions, and the ghost materials would need it too).

## R8. Tuning from screenshots

- One zoom level less put the close-up (zoom 5) under MapLibre's full atmosphere haze, which washed
  out the figures by day. The haze now fades between zoom 4 and 6 (was 5 to 7): the close-up is as
  clear as before, the follow view at zoom 4 unchanged.
- Phones: the scene is raised into the free part of the map between the buttons and the info sheet.
- Black flight feathers vanished against the night globe: slate grey instead.

## R9. Drawing cost outside events (SC-006)

Main plus worker thread time, `scripts/perf/measure.ts`, 1280x720, `main` and this branch in turns,
medians in ms/s:

| Batch                                | Scenario | `main` | Branch                        |
| ------------------------------------ | -------- | ------ | ----------------------------- |
| 1, 8 rounds                          | 3d-early | 148.6  | 148.8                         |
| 1, 8 rounds                          | 3d-late  | 157.4  | 166.8                         |
| 2, 9 rounds, three builds in rotation | 3d-late  | 165.1  | 164.3; with the fix 165.1     |
| 3, 10 rounds                         | 3d-late  | 160.6  | with the fix 157.1            |

Batch 1 showed 6 % more in the late scenario; the two larger batches did not repeat it, and the cause
of that difference was not found. Looking for it turned up one needless check per stand and frame,
which now runs only during a close-up ("the fix"). Conclusion: no growth beyond measurement noise.
