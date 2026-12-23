# Quickstart: Ambient Festive Music with Faint Bells

## Checks

```bash
pnpm verify
docker compose up -d --build --wait
pnpm --filter @santa/web exec playwright test music.spec.ts sleigh-bells-gifts.spec.ts mobile.spec.ts
```

Expected: all pass. By hand at http://localhost:8080/santa/: click once and music fades in within 3 s;
zooming does not change its level; the note button silences it and brings it back at the same place.

## Preparing a track

`IN` is the original, `GAIN` is -20 minus its integrated loudness (from the first command):

```bash
ffmpeg -i IN -af ebur128=peak=true -f null -
ffmpeg -i IN -map 0:a -map_metadata -1 -ar 44100 -ac 2 -b:a 160k -af \
"silenceremove=start_periods=1:start_threshold=-60dB,areverse,\
silenceremove=start_periods=1:start_threshold=-60dB,areverse,volume=GAINdB" OUT.mp3
```

Add it to `apps/web/src/audio/music/`, `musicTracks.ts` and `CREDITS.md`; the credits test checks they agree.
