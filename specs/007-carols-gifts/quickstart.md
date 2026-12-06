# Quickstart: Carols, a World-Sized Gift Count and Falling Gifts

## Prerequisites

`pnpm install`. Node 26. The route enrichment step needs network access once (Natural Earth
download, cached in `packages/route-data/.cache/`).

## Regenerate the route data (only when changing it)

```sh
pnpm --filter @santa/route-data enrich      # rescale gifts, add worldPopulation + landSpans
pnpm --filter @santa/route-data test        # schema, totals, spans sanity
```

Expected: `Σ stops.gifts = 4 150 000 000`, `worldPopulation.count = 8 300 000 000`,
`landSpans.length = 341`.

## Automated checks

```sh
pnpm verify          # lint, typecheck, unit tests, audit
pnpm e2e             # Playwright, includes carols-gifts.spec.ts
```

Key scenarios (see spec acceptance scenarios):

1. **Counter** (US1): the preview at a mid-flight instant over land: `info-gifts` grows while
   time runs, with no arrival. After return the summary shows 8 300 000 000.
2. **Carols** (US2): click on the page and `__SANTA_AUDIO__.unlocked` and `.playing` are true
   during the night. Zoom in and `gain` rises; zoom out to the start view and `gain` is about 0.
   The sound button sets `playing` false and survives a reload. Before departure `playing` is
   false.
3. **Falling gifts** (US3): 3D view, preview during a stop: `__SANTA_GIFTS__.active > 0`.
   2D view: `active === 0`.

## Manual check

`pnpm dev`, open the app, use the preview at about 25 Dec 00:05 local Europe, switch to 3D,
follow Santa and zoom in. Gifts tumble from the back of the sleigh and fade. Carols get louder
as you zoom in. Press the speaker button to silence them.
