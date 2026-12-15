# Quickstart: Landmark Photos

## Regenerate the photos (dev only, needs network)

```bash
pnpm --filter @santa/route-data photos          # all picks
pnpm --filter @santa/route-data photos milford-sound   # one landmark
```

The script checks each pick's licence on Commons (research R2) and refuses a file whose tags
are not allowlisted; it rewrites `data/landmark-photos.json` and `data/photos/*.webp`.

## Verify

```bash
pnpm test        # core schema, route-data real-data checks, card and About tests
pnpm lint && pnpm typecheck
docker compose up -d --build
pnpm --filter @santa/web e2e landmark-photo
```

Expected:

- Tapping the Milford Sound landmark opens the card with a fjord photo above the name and the
  caption "Photo: <author> · CC0" (or "Public domain") linking to Commons.
- A landmark listed under `none` opens the card without any photo frame.
- Blocking `**/*.webp` in the browser removes the frame and caption.
- About → Data and credits lists "Landmark photos" with one line per photo.
- `ls -l packages/route-data/data/photos` shows 640 × 427 WebP files of at most 80 KB each.
- The built main JS chunk grows by less than 5 KB compared with `main`.
