# Data Model: Starry Sky Around the Globe

## Star catalogue file (`apps/web/src/map/sky/stars.json`, generated)

| Field | Type | Rule |
|-------|------|------|
| `version` | integer | `1`; anything else is rejected |
| `source` | string | `"BSC5"` |
| `stars` | integer[] | flat quadruples `[ra, dec, vmag, bv]` in hundredths; length a multiple of 4; 4,000 to 6,000 stars |

Per quadruple: `ra` 0…35,999 (centi-degrees, J2000), `dec` −9,000…9,000, `vmag` −200…600
(V ≤ 6.00), `bv` −50…400 (carbon stars reach 3.86) (missing B−V written as 60). Sorted brightest first, so the brightest
stars draw last and stay on top where points overlap. The HR number is not shipped; the twinkle
hash uses the star's index in this order (stable for a given file version).

## Star (runtime, `catalogue.ts`)

Decoded once into typed arrays for the GPU:

- `direction: Float32Array` (3 per star): unit vector in the **celestial frame**
  (`x = sin α cos δ`, `y = sin δ`, `z = cos α cos δ`).
- `look: Float32Array` (4 per star): `size` (CSS px), `alpha`, and packed twinkle `period` (s) and
  `phase` (radians), from `starLook.ts`; period 0 means "does not twinkle".
- `color: Float32Array` (3 per star): muted sRGB from B−V.

## Sky plan (`skyPlan.ts`)

`{ stars: boolean; milkyWay: boolean; twinkle: boolean }`, derived from the render quality:
high → all true; low → stars only.

## Sky frame (derived each frame, `skyMath.ts`)

- `siderealDeg` = `siderealAngleDeg(displayedUtc)` (`@santa/core`).
- `skyRotation`: 3×3 rotation about the globe's y axis by −θ (celestial → globe frame).
- `camera`: the camera centre in globe units, from the inverse of the globe matrix.
- `visibility` (in the shaders): 0 behind Earth, 1 in open space, a short fade at the limb.

No state is stored between visits; nothing is written.
