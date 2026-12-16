# Quickstart: Automatic Landmark Tiles

```bash
pnpm install && pnpm test && pnpm lint && pnpm typecheck
docker compose up -d --build        # e2e target: http://localhost:8080/santa/
pnpm --filter @santa/web e2e auto-landmarks.spec.ts
```

- **A. Cycle (US1)**: on the globe, following, with two or more landmarks in view: a tile opens within
  1 s; after 10 s it names another landmark in view.
- **B. Nothing in view (US1)**: over the open ocean no tile opens.
- **C. Highlight (US2)**: the highlighted landmark is the one in the tile, for automatic tiles and for
  tapped ones in 2D; it goes when the tile closes.
- **D. Control (US3)**: the button closes the tile and the choice survives a reload; closing a tile
  skips that landmark; a tile opened by hand stays.
- **E. Phone (US4)**: at 390 x 844 no tile and no button.
- **F. Layout (FR-017)**: at 601x720, 768x1024, 1024x501 and 1280x720 the tile overlaps no panel and
  no button.
