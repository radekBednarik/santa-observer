# Quickstart: Render CPU Budget

## Measure

```sh
# Build and serve the app at the root (any copy works; the command routes /api/time itself).
BASE_PATH=/ pnpm --filter @santa/web build
cd apps/web && BASE_PATH=/ pnpm exec vite preview --port 4173 --strictPort &

# All scenarios, 5 runs each (about 2 minutes per scenario):
pnpm --filter @santa/web perf
# Fast display (no frame-rate limit), 2D only:
pnpm --filter @santa/web perf --scenario 2d-late,2d-late-snow --uncapped
```

See [contracts/perf-cli.md](contracts/perf-cli.md) for the options and output.

## Validate

1. **Cap on a fast display (US1, SC-001, SC-002)**: `--uncapped --scenario 2d-late` reports about
   60 fps (55 to 60) and a total at least 10 % below the uncapped baseline in
   [results.md](results.md). With `--scenario 2d-late-snow --uncapped` the total is still capped.
2. **Cap on a 60 Hz display (FR-003)**: without `--uncapped`, `2d-late` reports about 60 fps.
3. **Low quality (FR-002)**: unit tests of the frame gate and the ticker (30 fps interval);
   `quality.spec.ts` e2e still passes.
4. **Path (US2)**: `--scenario 2d-late,3d-late` shows the recorded saving; screenshots of 2D and
   3D late in the journey look the same as before; `daynight.spec.ts` (glow, layer order),
   `jezisek.spec.ts` (stardust, glow) and `context-restore.spec.ts` pass.
5. **Marker (US3)**: `--scenario 2d-late` shows the recorded saving; `smoke.spec.ts` (marker
   position), `sleigh-model.spec.ts` (icon hidden while the 3D figure shows) and
   `jezisek.spec.ts` pass; screenshots show the same marker, heading and night dimming.
6. **Everything else (FR-015)**: `pnpm verify` and the full e2e suite (`docker compose up -d
   --build`, then `pnpm e2e`) pass.
