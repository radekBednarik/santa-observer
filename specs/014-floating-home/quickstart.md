# Quickstart: validating the Floating Home (014)

Prerequisites: `pnpm install`; Docker for the e2e stack.

## Unit tests

```bash
pnpm --filter @santa/web test -- src/map/home src/map/model/homeModel src/map/model/stableModel src/map/layers
```

Expected: phase table (data-model.md), choreography continuity at both ends, layout invariants,
ambient stillness, 2D feature per bringer all pass.

## End-to-end

```bash
docker compose up -d --build
pnpm --filter @santa/web e2e -- home.spec.ts
```

Scenarios (contracts/home-ui.md):

1. Preview 1 h before Santa's departure, 3D → `data-home=drawn`, `data-home-phase=parked`, parts include `garage`, `stables`, `tree`, `elves`.
2. 6 s before departure → `leaving`, progress ≈ 0.5.
3. Departure + 1 s → `away`, home still drawn; `__SANTA_MODEL__` matches state as in `sleigh-model.spec.ts`.
4. Return + 6 s → `landing`; return + 13 s → `parked`.
5. Ježíšek chosen, before his departure → parts include `stable`, `star`; Bethlehem home point.
6. 2D view → `data-home-icon=visible`.
7. Reduced motion, 6 s before departure → `parked`.

## Manual look

Open `http://localhost:8080/santa/?preview=...` (preview controls), 3D, zoom to the North Pole;
watch the last 12 s of the countdown; switch to Ježíšek.
