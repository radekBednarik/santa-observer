# Quickstart: Starry Sky Around the Globe

## Prerequisites

- `pnpm install` at the repo root; Docker for the Compose stack used by Playwright.

## Unit tests

```sh
pnpm --filter @santa/core test -- sky
pnpm --filter @santa/web test -- sky
```

Expected: sidereal angle, catalogue, star look, sky math and plan suites pass.

## Regenerate the data (only when changing sources)

```sh
curl -o /tmp/bsc5.dat.gz http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz
node apps/web/scripts/make-sky.ts /tmp/bsc5.dat.gz   # writes apps/web/src/map/sky/stars.json
```

The Milky Way conversion command is in `apps/web/src/map/sky/README.md`.

## See it

```sh
docker compose up -d --build
```

Open `http://localhost:8080/santa/`, switch to the globe, stop following and zoom out:

1. Stars fill the space around Earth, none over Earth; Orion is recognisable.
2. Rotate the globe: the stars move with the view.
3. Preview at 600×: the sky slowly turns with Earth.
4. A faint Milky Way runs through Cygnus, Sagittarius and Crux.
5. With reduced motion (OS setting): stars, no twinkle, no Milky Way.
6. Switch to 2D: unchanged map.

## E2E

```sh
pnpm --filter @santa/web e2e -- starry-sky
```

Then the full suite alone (`pnpm --filter @santa/web e2e`).

## Performance

Side by side with `main` (see research R9): the following-globe median must not rise by more than
5 %.

### Result (2026-12-19, T023)

`3d-late` at 1280×720, `main` and this branch served side by side, 9 alternating `--runs 1`
rounds: median total main-thread + worker cost **155.8 ms/s on main, 154.5 ms/s with the sky**
(no measurable increase; spread of single runs ±10 %). Frame rate unchanged (≈25 fps in headless
software WebGL for both). Download: star catalogue chunk 40.9 KB gzip (every 3D visitor), Milky
Way picture 123 KB (high quality only).
