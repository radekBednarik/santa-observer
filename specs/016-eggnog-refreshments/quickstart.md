# Quickstart: Eggnog Refreshments (016)

## Regenerate the data (only when the route changes)

```bash
pnpm --filter @santa/route-data refreshments   # writes route.refreshments into data/route.json
pnpm --filter @santa/route-data test           # data checks: 10-12, both kinds, gaps, land/water
```

## Unit tests

```bash
pnpm --filter @santa/core test     # schema, timing with pit stops, refreshment state, Ježíšek
pnpm --filter @santa/web test             # poses, 2D features, zoom, sound cues, panels
```

## See it

1. `docker compose up -d --build`, open `http://localhost:8080/santa/`.
2. Open preview mode and jump to a pit stop's start (times listed by
   `node -e` over `refreshmentTimes`, or click a mug marker: the card shows its time).
3. Expect: Santa parks beside a wooden hut, mug badge in 2D, info panel "Refreshing at ...",
   counter increases when drinking ends; the next delivery arrival time is unchanged.
4. Jump into an air drop: a biplane flies in, lowers a basket, flies away; in follow view on the
   globe the camera eases in two zoom levels and back.
5. Switch to Ježíšek: angel huts, two angels with a basket, "hot cocoa" texts, times 6 h earlier.

## e2e

```bash
pnpm --filter @santa/web e2e -- refreshments.spec.ts
```
