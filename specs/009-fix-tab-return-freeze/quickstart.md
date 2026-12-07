# Quickstart: Validate the Tab-Return Fix

## Automated

```sh
pnpm --filter @santa/web test -- quality      # unit: resume() semantics
docker compose up -d --build                  # stack for e2e
pnpm e2e -- tab-return                        # e2e: both scenarios below
```

## Scenarios (see [contracts/quality-monitor.md](./contracts/quality-monitor.md))

1. **Busy return stays high (US1)**: 2D map; 6 s of healthy frames (warm-up passes); hide, show;
   6 s of slow frames. Expected: `data-quality="high"`.
2. **Low verdict withdrawn (US2)**: 3D globe; 11 s of slow frames. Expected `data-quality="low"`
   and `data-model-animated="false"`. Hide, show. Expected at once: `data-quality="high"`, then
   `data-model-animated="true"`.

## Manual

Open the globe in a browser, watch the reindeer gallop, switch to another tab for a minute, come
back: the map jumps to Santa and the reindeer keep galloping.
