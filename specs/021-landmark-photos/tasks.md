---
description: "Task list for Landmark Photos"
---

# Tasks: Landmark Photos

**Input**: Design documents from `/specs/021-landmark-photos/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-and-data.md,
quickstart.md

**Tests**: TDD is mandatory for critical logic (constitution III): the photo schema and licence
allowlist, the licence tag classification of the script, the real-data checks, the card's
picture states and the About list get failing tests first. No timing tests.

**Organization**: by user story. The photo data (schema, script, curated picks, committed files,
loader) is shared by all three stories and is built in the Foundational phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- **[Story]**: the user story (US1 to US3)

---

## Phase 1: Setup

- [X] T001 Add `sharp` pinned to `0.35.5` (the version already in pnpm-lock.yaml) to packages/route-data/package.json devDependencies, add the `"photos": "node scripts/photos.ts"` script and the subpath export `"./photos": "./src/photos.ts"`; `pnpm install`; make sure no `minimumReleaseAgeExclude` entry lands in pnpm-workspace.yaml and that sharp's install scripts run (add it to `onlyBuiltDependencies` in pnpm-workspace.yaml if pnpm blocks them)

---

## Phase 2: Foundational (photo data, blocks all stories)

- [X] T002 [P] Write failing tests in packages/santa-core/src/flyover/photos.test.ts for `parseLandmarkPhotos`: accepts a valid `{ version: 1, photos, none }`; rejects `licence` other than `"Public domain" | "CC0"`, `licenceTag` not in the allowlist, a CC0 tag with licence "Public domain" (and the reverse), `alt` outside "10-140 chars", `author` outside "1-120 chars" or containing `<`, `sourceUrl` not starting with `https://commons.wikimedia.org/wiki/File:`, `width`/`height` other than 640/427, a landmark id duplicated across `photos` and `none`, an empty `none[].reason`; `isAllowedLicenceTag` accepts `Cc-zero`, `PD-self`, `PD-USGov-NPS`, `PD-old-100` and rejects `PD-US-expired`, `PD-Australia`, `Cc-by-sa-4.0`
- [X] T003 Implement packages/santa-core/src/flyover/photos.ts (valibot schema, `LandmarkPhoto`, `LandmarkPhotoData`, `PHOTO_LICENCE_TAGS`, `isAllowedLicenceTag`, `licenceForTag`, `parseLandmarkPhotos`, `LandmarkPhotosValidationError`) per data-model.md and research R2, and re-export it from packages/santa-core/src/flyover/index.ts
- [X] T004 [P] Write failing tests in packages/route-data/scripts/photoLicence.test.ts for the pure helpers of the script: `classifyLicence(shortName, templates)` returns the allowed tag only when the short licence is "Public domain" or "CC0" and every licence template (names starting `PD-`, `Cc-`, `CC-`, `CC0`, `GFDL`, `FAL`, `Attribution`) is allowlisted (a PD tag next to `Cc-by-sa-4.0` is refused; `PD-Art` counts only with `PD-old-100`); `cleanAuthor(html)` strips tags and collapses whitespace and limits to 120 chars
- [X] T005 Implement packages/route-data/scripts/photoLicence.ts to pass T004
- [X] T006 Implement packages/route-data/scripts/photos.ts: read scripts/photoPicks.json and data/landmarks.json, fail on unknown or missing landmark ids; per pick with a file fetch Commons `imageinfo` (`url|extmetadata|size`, `iiurlwidth=1280`) and `templates` with a descriptive User-Agent and no personal data, classify the licence (T005), download the thumbnail, crop 3:2 at `focus` and resize to 640 × 427 with sharp, encode WebP quality 70 lowering by 5 down to 50 until ≤ 80 KB, strip metadata, write data/photos/<id>.webp; write data/landmark-photos.json validated with `parseLandmarkPhotos`; delete orphan files; optional CLI argument limits the run to one landmark id (keeps the other records)
- [X] T007 Curate packages/route-data/scripts/photoPicks.json for all 61 landmarks: browse each landmark's Commons category for Public domain / CC0 files (research R1), view candidate thumbnails, pick a classic, recognisable daylight landscape view with no people in focus, write `alt` (10-140 chars) and `focus`; `file: null` with a `reason` only when no acceptable picture exists; run `pnpm --filter @santa/route-data photos`, look at every generated WebP and re-pick bad crops
- [X] T008 Write failing real-data tests in packages/route-data/src/photos.test.ts: data validates; every id in data/landmarks.json is in exactly one of `photos` or `none`; no unknown ids; each photo file exists, is WebP 640 × 427, ≤ 80 KB; total ≤ 4 MB; no orphan files in data/photos; at least 55 photos (SC-001); `photoUrl` returns a URL for each photo id and `undefined` for a `none` id
- [X] T009 Implement packages/route-data/src/photos.ts: `landmarkPhotos` (parsed JSON) and `photoUrl(id)` using `new URL(\`../data/photos/${id}.webp\`, import.meta.url).href`; build the web app and confirm the WebP files are emitted under `assets/` with hashes
- [X] T010 [P] Write failing tests in apps/web/src/geo/useLandmarkPhotos.test.ts and implement apps/web/src/geo/useLandmarkPhotos.ts: a module-level cached dynamic `import('@santa/route-data/photos')`, `preloadLandmarkPhotos()`, and a hook returning `'loading' | 'failed' | index` (index: landmark id → `{ photo, url }`); a failed import reports `'failed'` without throwing; call `preloadLandmarkPhotos()` where the places data finishes loading in apps/web/src/geo/usePlaces.ts

**Checkpoint**: photo data and loader ready.

---

## Phase 3: User Story 1 - See what the landmark looks like (P1) MVP

**Goal**: the landmark card shows its photo as a 3:2 banner above the name.

**Independent test**: open the Milford Sound card; a photo with alt text is shown above the name
in a 3:2 frame; the text is there at once.

- [X] T011 [US1] Write failing tests in apps/web/src/panels/LandmarkCard.test.tsx: with photos loaded and a pictured landmark, `figure[data-testid="landmark-photo"]` precedes the `h2`, the `img` has the record's `alt`, `width="640"`, `height="427"`, `src` = the photo URL; switching to another landmark shows that landmark's `src` only; with photos `'loading'` an empty 3:2 frame is reserved (no img, no caption) and it is removed when the loaded data has no photo for the landmark; with `'failed'` no figure; the image has no click handler and is not focusable; close/Escape behaviour unchanged
- [X] T012 [US1] Implement the banner in apps/web/src/panels/LandmarkCard.tsx (figure keyed by landmark id, `decoding="async"`) and styles in apps/web/src/styles/ (full card width with negative margins to the card edge, rounded top corners, `aspect-ratio: 3 / 2`, `object-fit: cover`; close button on a round semi-opaque background over the photo, 2 rem target, FR-014; `h2` keeps its margin)
- [X] T013 [US1] Write apps/web/e2e/landmark-photo.spec.ts: open the Milford Sound card (as in flyover.spec.ts), check the photo is visible above the name, has a non-empty alt, is loaded from the app's own origin (`naturalWidth` 640), and the card's text box does not move between before and after the image loads (SC-005); run the existing specs that open the landmark card (`grep -rl landmark-card apps/web/e2e`) and fix any that the taller card breaks by moving the test's tap spot, not the layout

**Checkpoint**: MVP: photos visible in the card.

---

## Phase 4: User Story 2 - Know where the picture comes from (P2)

**Goal**: caption with author, licence and source link; About lists all photo credits.

**Independent test**: caption text and link on the card; About has one credit line per photo.

- [X] T014 [P] [US2] Extend apps/web/src/panels/LandmarkCard.test.tsx with failing tests and implement the caption in apps/web/src/panels/LandmarkCard.tsx: `figcaption a[data-testid="landmark-photo-credit"]` with text `Photo: <author> · <licence>`, `href` = `sourceUrl`, `target="_blank"`, `rel="noopener noreferrer"`; small, muted, readable in every basemap and in Jezisek mode
- [X] T015 [P] [US2] Write failing tests in apps/web/src/panels/About.test.tsx and implement in apps/web/src/panels/About.tsx a "Landmark photos" heading and `ul[data-testid="photo-credits"]` with one `li` per photo: `<a href=sourceUrl>Landmark name</a> by <author> (<licence>).` (names from the landmarks in the places data, falling back to the id), "Loading…" while the photo module loads
- [X] T016 [US2] Extend apps/web/e2e/landmark-photo.spec.ts: caption text matches `Photo: .+ · (Public domain|CC0)` and links to commons.wikimedia.org in a new tab; About lists at least 55 photo credits

---

## Phase 5: User Story 3 - No picture, no gap (P3)

**Goal**: no frame, no broken image, no caption when a photo is missing or fails.

**Independent test**: a card for a `none` landmark (or a stub) and a card whose image fails show
the card as before.

- [X] T017 [US3] Extend apps/web/src/panels/LandmarkCard.test.tsx with failing tests and implement in apps/web/src/panels/LandmarkCard.tsx: a landmark without a photo record shows no figure; an `img` `error` event removes the figure and caption for that landmark only (another landmark's photo still shows); closing the card while the image loads leaves no error
- [X] T018 [US3] Extend apps/web/e2e/landmark-photo.spec.ts: with `**/*.webp` routed to abort, opening the Milford Sound card shows no `landmark-photo` and no caption, and the name, country and fact are visible

---

## Phase 6: Polish & Cross-Cutting

- [X] T019 [P] Measure the main JS chunk on `main` and on the branch (`pnpm --filter @santa/web build`, gzip sizes) and the total size of data/photos; record the numbers in specs/021-landmark-photos/results.md (SC-003, FR-011), plus the largest photo's size as the SC-004 proxy
- [X] T020 [P] Update README.md: the feature, where the photos come from, how to regenerate them (`pnpm --filter @santa/route-data photos`), the licence rule
- [X] T021 Visual check on the docker compose stack (desktop 1280 × 800 and phone 360 × 740 and 412 × 915): screenshots of the Milford Sound card in 2D and 3D and in Jezisek mode; record in results.md; delete scratch specs from apps/web/e2e before committing
- [X] T022 Run the full gate: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit --audit-level=critical`, the full e2e suite alone (no parallel Playwright runs), Workers smoke (`pnpm cf:dev` + contract e2e), `docker compose build` (sharp is now in the web image's build stage through route-data's dev dependencies; confirm it installs without build-script approval); mark tasks done

---

## Dependencies

- T001 → T006, T009. T002 → T003 → T006, T008, T009. T004 → T005 → T006 → T007 → T008/T009.
- T009 → T010 → US1 (T011-T013) → US2 (T014-T016) and US3 (T017-T018) → Polish.
- US2 and US3 only depend on US1's card markup; they can run in either order.

## Parallel examples

- Phase 2: T002 and T004 (different packages) together.
- US2: T014 (card) and T015 (About) together.
- Polish: T019 and T020 together.

## Implementation strategy

MVP is Phase 1 + 2 + US1: every landmark card shows its photo. Then credits (US2), then the
fallback (US3), then polish. Each task follows the constitution's per-task loop: failing test,
implementation, lint/type/test/audit, independent reviewer sub-agent (max 3 rounds).

---

## Phase 7: Convergence

- [X] T023 Take screenshots of a pictured landmark card in the 2D map and in Ježíšek mode (docker compose stack, 1280 x 800), check the caption stays readable on both themes and record the result in specs/021-landmark-photos/results.md per T021 / spec edge case "Dark map styles and the Jezisek mode" (partial)
- [X] T024 Align specs/021-landmark-photos/contracts/ui-and-data.md "About" with the implemented markup (a "Landmark photos" credits entry in the Data and credits list holding `ul[data-testid="photo-credits"]`, like the 3D model credits) per contracts/ui-and-data.md About (partial)
- [X] T025 Record the user-requested loading decisions (photos served without the Worker on Cloudflare via `!/assets/*.webp`, card image fetched with `fetchpriority="high"`) as research R9 in specs/021-landmark-photos/research.md per plan: loading on demand (unrequested)
