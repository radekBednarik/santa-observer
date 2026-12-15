# Results: Landmark Photos

Measured on 2026-12-15.

## Coverage and licences (SC-001, SC-002, FR-013)

- 59 of 61 landmarks have a photo (goal: at least 55).
- Without a photo: **Angel Falls** (no public-domain or CC0 photo of the falls on Commons) and
  **Lalibela** (the only usable photo is also licensed CC BY-SA and GFDL, so it was refused).
- Licences: 44 CC0 (`Cc-zero`) and 15 public domain (`PD-self` 9, `PD-author-FlickrPDM` 2,
  `PD-author` 1, `PD-USGov` 1, `PD-USCG` 1, `PD-USGov-Military-Navy` 1).
  Every record links to its Commons file page, which states the licence.
- The generator refused, and so never shipped, files that carried an extra CC BY-SA or GFDL
  licence next to a public-domain tag.

## Size (FR-011, SC-003, SC-004)

| Measure | Value | Budget |
|---|---|---|
| Photos in all | 2.3 MB (59 files) | 4 MB |
| Largest photo | 79 KB (easter-island) | 80 KB |
| Main JS chunk, gzip | 125.58 KB on `main`, 126.76 KB on the branch (+1.18 KB) | +5 KB |
| Photo credits chunk (lazy), gzip | 6.78 KB | - |

The largest photo is 79 KB, so a card's photo arrives well within a second on a typical
connection; the card's text shows at once (SC-004).

## Visual check (T021)

Docker compose stack, Great Wall of China card in the 3D view:

- 1280 x 800: banner across the full card, caption under it, round close button visible on the
  photo, name, country and fact below.
- 412 x 915: the whole card fits on screen.
- 2D map and Ježíšek mode (1280 x 800): same layout; the caption stays readable on both the
  Santa (green) and Ježíšek (blue) panel themes.
- 360 x 740: the card keeps its existing height limit and scrolls inside, as stop details already
  do on small phones; the photo, caption and close button are visible, the text is one swipe away.
  The 3:2 banner was kept on phones as chosen in the interview.

## Loading and caching

- A photo is fetched only when its card opens (19-80 KB each); the 6.78 KB credits chunk is
  preloaded once the place data has arrived. The card's image is fetched with
  `fetchpriority="high"`, ahead of map tiles requested at the same moment.
- Photos are content-hashed assets: `Cache-Control: public, max-age=31536000, immutable` on the
  Pi (nginx `assets/` location) and on Cloudflare (generated `_headers`).
- Cloudflare: `.webp` was added to the asset-first list in `apps/edge/wrangler.jsonc`, so photos
  are served from static assets without running (and metering) the Worker. Checked on the local
  Workers runtime (`pnpm cf:dev`): `image/webp`, immutable caching, contract and photo e2e pass.

## Gates

- Unit tests: all packages pass. Lint and typecheck clean.
- Full e2e suite against the docker compose stack: 139 passed, 1 skipped, 1 failed once
  (`festive.spec.ts` reduced motion, a fixture time-stub error unrelated to the card); it passed
  three times out of three on rerun.
