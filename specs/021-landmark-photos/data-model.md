# Data Model: Landmark Photos

## Photo pick (input, hand-curated)

`packages/route-data/scripts/photoPicks.json`: one entry per landmark id of
`data/landmarks.json` (all 61, no extra ids).

| Field | Type | Rule |
|---|---|---|
| `landmark` | string | an id in `landmarks.json`; unique |
| `file` | string or null | Commons file title without `File:`; `null` means no picture |
| `alt` | string | 10-140 chars, describes what the picture shows (required when `file` is set) |
| `focus` | `centre` \| `top` \| `bottom` \| `left` \| `right` | crop anchor, default `centre` |
| `authorOverride` | string, optional | replaces the author read from Commons |
| `reason` | string | required when `file` is null: why no picture |

## Landmark photo (output, committed)

`packages/route-data/data/landmark-photos.json`:

```json
{ "version": 1,
  "photos": [ { "landmark": "milford-sound", "author": "…", "licence": "CC0",
                "licenceTag": "Cc-zero", "sourceUrl": "https://commons.wikimedia.org/wiki/File:…",
                "alt": "…", "width": 640, "height": 427 } ],
  "none": [ { "landmark": "…", "reason": "…" } ] }
```

| Field | Type | Rule |
|---|---|---|
| `version` | literal 1 | |
| `photos[].landmark` | string | unique across `photos` and `none`; kebab-case id |
| `photos[].author` | string | 1-120 chars, no HTML |
| `photos[].licence` | `"Public domain"` \| `"CC0"` | FR-002 |
| `photos[].licenceTag` | string | in the allowlist (research R2); CC0 tags ⇒ licence "CC0" |
| `photos[].sourceUrl` | string | starts with `https://commons.wikimedia.org/wiki/File:` |
| `photos[].alt` | string | 10-140 chars |
| `photos[].width`, `height` | 640, 427 | the shipped size (3:2) |
| `none[].landmark` | string | unique; landmark without a picture |
| `none[].reason` | string | non-empty |

The image of a photo record is `packages/route-data/data/photos/<landmark>.webp`.

Validation (FR-012), in tests:

- schema (core, `parseLandmarkPhotos`): fields and types above, unique landmark ids, licence and
  tag consistency, allowlisted tags;
- real data (route-data): every landmark id in `landmarks.json` is in exactly one of `photos` or
  `none`; no unknown ids; every photo file exists, is WebP, 640 × 427, ≤ 80 KB; total ≤ 4 MB; no
  orphan files in `data/photos`; at least 55 photos (SC-001).

## Web state

No store change. `useLandmarkPhotos()` returns `'loading' | 'failed' | LandmarkPhotoIndex`,
where the index maps a landmark id to `{ photo, url }`. The card keeps a local `failed` id set
for images that did not load.
