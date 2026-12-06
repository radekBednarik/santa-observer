# Quickstart: Validate Sleigh Bells and Favicon

## Unit tests

```sh
pnpm --filter @santa/web test -- src/audio src/panels
```

Expect: rhythm (trot rate 1.5-3/s, idle mean gap >= 1.5 s, jitter bounds, determinism, no burst
after a gap), seeded random, bell player (fake context: unlock, decode, schedule, fade, pauseNow,
failure), credits (file exists, < 1 MB), About and SoundButton wording.

## E2E on the composed stack

```sh
docker compose up -d --build --wait
pnpm --filter @santa/web e2e -- sleigh-bells-gifts first-visit subpath
```

Expect: no audio before a key press; after it the WAV is fetched, `mode` is `trot` in flight
(`shakes` grows) and `idle` at Khartoum; button toggles and persists; no carol request; favicon
links resolve with 200 under the base path.

## Manual

Open the app, click once while Santa flies: steady sleigh bells, louder when zooming in. Wait for
an arrival: soft occasional jingles. Toggle the speaker. Check the Santa hat in the tab (light and
dark browser themes).
