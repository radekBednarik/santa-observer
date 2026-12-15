# Research: Landmark Photos

## R1 - Source of the pictures

- **Decision**: Wikimedia Commons. Candidates are found per landmark by listing the files of the
  landmark's Commons category (`generator=categorymembers`) with `imageinfo` + `extmetadata`
  (`LicenseShortName`, `Artist`, `Credit`, `ImageDescription`) and keeping only those whose short
  licence is "Public domain" or "CC0". The chosen file per landmark is recorded by hand in
  `packages/route-data/scripts/photoPicks.json`.
- **Rationale**: Commons has machine-readable licence data for every file and many CC0 uploads
  (Flickr CC0, Unsplash-era CC0, U.S. government works). The full-text search API was refusing
  queries ("too busy") during planning; category listing worked and is enough.
- **Alternatives considered**: Wikidata `P18` image of each landmark (mostly CC BY-SA, rejected
  by the licence decision); Unsplash/Pexels (own licences, not public domain); NASA/NPS sites
  directly (only cover a few landmarks; their files are also on Commons).

## R2 - Licence check

- **Decision**: The generation script reads the file page's templates (`prop=templates`,
  namespace 10) and its `extmetadata.LicenseShortName`. A file passes only when the short licence
  is "Public domain" or "CC0" **and** every licence template on it is in the allowlist:
  `Cc-zero`, `CC0`, `PD-self`, `PD-author`, `PD-user`, `PD-user-w`, `PD-release`, `PD-USGov`
  and its `PD-USGov-*` agency variants, `PD-old-100`, `PD-old-100-expired`,
  `PD-old-auto-expired`, `PD-Art` (only together with `PD-old-100`). Files under the Unsplash
  licence count only when they also carry `Cc-zero` (uploads from before 2017). The matched tag is
  stored per photo (`licenceTag`) so a unit test re-checks every committed record against the
  same allowlist, and the source page records the tag for a human to recheck.
- **Country-limited marks rejected**: `PD-US-expired`, `PD-US-no-notice`, `PD-US-not-renewed`,
  `PD-Australia`, `PD-NZ`, `PD-1996`, `PD-old-70` alone, `PD-ineligible-USonly`, and any template
  not in the allowlist (e.g. a `Cc-by-*` dual licence next to a PD tag makes the file ambiguous
  and it is rejected).
- **Rationale**: FR-013. An allowlist fails safe: an unknown tag blocks the file instead of
  letting it through.

## R3 - Crop and format

- **Decision**: `sharp` 0.35.5 (dev dependency of route-data; already in the lockfile through
  another package, so it satisfies pnpm's minimumReleaseAge). The script downloads the Commons
  thumbnail at 1280 px width (`iiurlwidth`), crops to 3:2 with a per-pick focus (`centre`,
  `top`, `bottom`, `left`, `right` → sharp `position`), resizes to **640 × 427** and encodes WebP
  at quality 70 (effort 6), lowering quality in steps of 5 down to 50 until the file is ≤ 80 KB.
  Metadata (EXIF) is stripped.
- **Rationale**: The card is 20 rem (320 CSS px) wide on desktop and up to about 390 CSS px on
  phones; 640 px covers 2× desktop and about 1.6× phones. WebP is supported by all target
  browsers. 61 × ~50 KB ≈ 3 MB, under the 4 MB budget.
- **Alternatives considered**: AVIF (smaller but slow to encode and decode, marginal gain at this
  size); `srcset` with two sizes (doubles the files for little visible gain); ImageMagick CLI
  (not reproducible across machines; sharp is a pinned package).

## R4 - Credits text

- **Decision**: `author` is taken from `extmetadata.Artist` with HTML stripped and whitespace
  collapsed; when it is empty or only a link, from `Credit`; a pick may override it
  (`authorOverride`, e.g. "U.S. National Park Service") when the metadata is unusable (e.g.
  "Unknown author" for an old print is kept as "Unknown author"). `licence` is "CC0" when the
  allowed tag is a CC0 tag, else "Public domain". `sourceUrl` is the Commons file page
  (`https://commons.wikimedia.org/wiki/File:...`). `alt` is written by hand in the pick list.
- **Rationale**: FR-002, FR-007; the Commons page states the licence, which satisfies SC-002's
  traceability.

## R5 - Loading on demand

- **Decision**: `@santa/route-data` gets a subpath export `./photos` (`src/photos.ts`) that
  imports `data/landmark-photos.json`, validates it with `parseLandmarkPhotos` and maps each id
  to `new URL(\`../data/photos/${id}.webp\`, import.meta.url).href`. Vite turns the template
  `new URL` into a glob of hashed asset URLs. The web app loads the module with a dynamic
  `import()` the first time the landmark card or About opens (a small hook with a module-level
  promise cache), so the credits and URL map sit in their own chunk and the main bundle only
  gains the loader (well under 5 KB, SC-003). The `<img>` itself is fetched only when the card
  renders it (FR-005).
- **Rationale**: Same pattern as `routeUrl`/`placesUrl` (hashed, immutable assets); no new
  network endpoint; works on nginx and Workers unchanged.
- **Alternatives considered**: putting photo records into `places.json` (would make the
  geography file carry image concerns and the core flyover schema stricter); copying images into
  `apps/web/public` (no content hash, so no immutable caching, and stale images after updates).

## R6 - Card rendering states

- **Decision**: In `LandmarkCard`, when the photo module is loaded and the landmark has a photo,
  render `<figure class="landmark-photo">` with an `<img>` (`width=640 height=427`, CSS
  `aspect-ratio: 3 / 2`, `object-fit: cover`, `decoding="async"`) and a `<figcaption>` link.
  The figure is keyed by landmark id so a new landmark never shows the previous image. An
  `onError` handler marks the id as failed in component state and the figure is not rendered.
  Whether a landmark has a photo is only known once the module is loaded, so the module is
  preloaded as soon as the places data arrives (after the first render, before any landmark can
  be tapped); a card opened before that reserves the 3:2 frame while the module loads and drops
  it only if the landmark turns out to have no photo. The close button gets a
  round, semi-opaque background so it stays visible over the photo (FR-014).
- **Rationale**: FR-003, FR-004, FR-006, SC-005: the text never moves once the card is open,
  because the frame size is fixed before the image arrives.

## R7 - About credits

- **Decision**: A "Landmark photos" list in About's "Data and credits" section, one line per
  photo: landmark name (link to source page), "by <author> (<licence>)", same style as the 3D
  model credits. It reads from the same lazy module; while it loads, the list shows "Loading…".
- **Rationale**: FR-009 and consistency with existing credits.

## R8 - Layout tests and the taller card

- **Decision**: The card grows by about 213 px on desktop (3:2 of 320 px) and about 260 px on a
  412 px phone. On phones the card already scrolls (`max-height`, `overflow-y: auto`). Existing
  e2e specs that open the landmark card (`flyover.spec.ts`) are checked; specs that only use stop
  details are unaffected because the photo is only in the landmark card.
- **Rationale**: Memory of earlier features: taller panels break tap-spot based specs; this
  change is limited to the landmark card.

## R9 - Serving and fetch priority (added during implementation, at the user's request)

- **Decision**: On Cloudflare, `!/assets/*.webp` joins the asset-first list in
  `apps/edge/wrangler.jsonc`, so photos are served from static assets with the generated
  `_headers` (immutable caching) without running, and metering, the Worker. The card's `<img>`
  carries `fetchpriority="high"`, since the visitor is waiting for it while map tiles may be
  loading at the same moment.
- **Rationale**: The user asked for the photos to be as cheap and fast to serve as possible.
  Per-card loading stays (R5): fetching all 59 photos (2.3 MB) up front would cost every visitor
  for cards most never open.
- **Alternatives considered**: bulk prefetch after load (rejected, see above); `srcset` variants
  (R3).

