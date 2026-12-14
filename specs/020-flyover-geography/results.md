# Results: Flyover Geography

## SC-005: processor load (T028a)

`pnpm --filter @santa/web perf --runs 3 --scenario 2d-late,3d-late` (specs/019 contract), the
same machine, `main` (7717190) and this branch built with `BASE_PATH=/` and served side by side
with `vite preview`. Medians of 3 runs, 640x400, stubbed tiles (the place layers and the lookup
are active; text glyphs are stubbed, landmark pictures are drawn).

| Scenario | main total | branch total | change | main fps | branch fps |
|---|---|---|---|---|---|
| 2d-late | 118.2 ms/s | 122.3 ms/s | +3 % | 60.1 | 60.1 |
| 3d-late | 202.7 ms/s | 200.8 ms/s | -1 % | 44.2 | 42.2 |

Within the run-to-run spread (2-3 %): no measurable cost. The 3D frame rate in headless
software WebGL is not the target device's; it moves by about the same amount between runs.

## SC-005: download

`places.json`: 857 KB raw, 279 KB gzip (budget 600 KB, checked by
`packages/route-data/src/places.test.ts`). Served as `data/places.<hash>.json` with the route's
immutable caching, gzip on the Pi (nginx `application/json`) and on Cloudflare.

## SC-006: first view not delayed

The place data is requested by `usePlaces` only once the app is `ready` (route and config
loaded, map mounting), never before; the first map view does not wait for it.

## Visual check (T029)

Real OpenFreeMap tiles, 1280x800, journey 2026-12-24 22:27:30 UTC (over the Sahara):

- Far out (zoom 2.6): "AFRICA", "EUROPE", "Atlantic Ocean"; country names from the basemap.
- Tilted follow view (zoom 4, curvature in view): Europe, Mediterranean, Black, Red and Caspian
  Seas, Sahara, Sahel, Arabian Peninsula, Alps, Atlas and Zagros Mountains, Lake Tana and
  landmark pictures (Acropolis, Mount Etna, Petra, Prague Castle, Eiffel Tower).
- Zoom 5.8: Sahara, Mediterranean Sea, Nile, Anatolia, Pyramids of Giza, Church of the
  Nativity, Petra.
- Satellite basemap: all names legible with the darker halos.

This check led to one change: the middle tier first started at zoom 4.5, which left the tilted
follow view (zoom 4) with no new names; it now starts at 3.5 (research R6).
