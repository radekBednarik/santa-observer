# Contract: UI and Data (Landmark Photos)

## Landmark card (`data-testid="landmark-card"`)

Order inside the card when the landmark has a loadable photo:

1. close button (top right, over the photo, round semi-opaque background, 2 rem target)
2. `figure[data-testid="landmark-photo"]`
   - `img` with `alt` = record's `alt`, `width="640" height="427"`, rendered 3:2, full card
     width, `src` under the app's own `assets/` path
   - `figcaption a[data-testid="landmark-photo-credit"]` text `Photo: <author> · <licence>`,
     `href` = `sourceUrl`, `target="_blank"`, `rel="noopener noreferrer"`
3. `h2` landmark name, then country, then fact (unchanged)

No photo, photo module not loaded, or the image fired `error`: no `figure`, no caption; the
card is exactly as before this feature.

The image is not focusable and has no click handler. Opening, closing, Escape and "Follow"
behave as in specs/020.

## About

Inside "Data and credits", one entry `li[data-testid="about-photos"]` reading "Landmark photos
(public domain or CC0, from Wikimedia Commons):", holding `ul[data-testid="photo-credits"]` with
one `li` per photo: `<a href=sourceUrl>Landmark name</a> by <author> (<licence>).`, like the 3D
model credits. While the credits load it reads "Loading…"; if they cannot load, the entry is left
out.

## Data

- `@santa/route-data/photos` exports `landmarkPhotos: LandmarkPhotoData` and
  `photoUrl(landmarkId): string | undefined`.
- `@santa/core` exports `parseLandmarkPhotos(input): LandmarkPhotoData` (throws
  `LandmarkPhotosValidationError`), `PHOTO_LICENCE_TAGS`, `isAllowedLicenceTag(tag)`.

## HTTP

Images are served as `<base>/assets/<id>-<hash>.webp`, `Content-Type: image/webp`,
`Cache-Control: public, max-age=31536000, immutable` on both targets (existing `assets/` rules).
No other request is added.
