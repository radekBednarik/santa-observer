# Quickstart: validating Day and Night (specs/015)

## Prerequisites

- `pnpm install` at the repo root; Docker for the compose stack.

## Unit tests

```sh
pnpm --filter @santa/core test -- sun          # ephemeris vs Astronomy Engine fixtures (SC-001)
pnpm --filter @santa/web test -- daynight      # plan, tick, glow, atmosphere, model lighting
pnpm verify                                    # lint, typecheck, all tests, audit
```

## End to end

```sh
docker compose up -d --build
pnpm e2e -- daynight
```

Expected (see contracts/daynight.md for the hooks):

1. Preview at 2026-12-21 12:00 UTC, satellite, 2D: a pixel over the Sahara is bright, a pixel over
   the North Pacific (night) is clearly darker; `data-subsolar` ≈ `-23.4,0.4`.
2. Same in 3D: the sunlit hemisphere faces the subsolar point; the halo is brighter on the day limb.
3. Night map: a day-side ocean pixel is lighter than a night-side ocean pixel.
4. Low quality: no request for `textures/night-lights.jpg`.

## Manual check

- Run preview at a fast rate and watch the terminator glide westward without jumps.
- Follow Santa across the terminator in 3D: lit side faces the sun by day, warm in twilight, dim
  and moonlit at night; the North Pole home is dark but cosy before departure.
