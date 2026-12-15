/**
 * Landmark photos for the fact cards (specs/021 research R1-R4).
 *
 *   pnpm --filter @santa/route-data photos              # every pick
 *   pnpm --filter @santa/route-data photos <landmark>   # one landmark, keeps the others
 *
 * Reads the hand-curated scripts/photoPicks.json (one entry per landmark of data/landmarks.json),
 * checks each picked Wikimedia Commons file's licence (public domain worldwide or CC0 only,
 * scripts/photoLicence.ts), downloads it once into .cache/photos/, crops it to 3:2 and writes a
 * 640 x 427 WebP of at most 80 KB to data/photos/<landmark>.webp, then writes
 * data/landmark-photos.json (validated with parseLandmarkPhotos). Refuses a file whose licence
 * does not pass instead of skipping it, so a bad pick is never shipped silently.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  COMMONS_FILE_PAGE,
  licenceForTag,
  parseLandmarkPhotos,
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  type Landmark,
  type LandmarkPhoto,
  type LandmarkPhotoData,
} from '@santa/core';
import { classifyLicence, cleanAuthor, licenceTemplates } from './photoLicence.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = `${ROOT}.cache/photos`;
const PICKS_FILE = `${ROOT}scripts/photoPicks.json`;
const LANDMARKS_FILE = `${ROOT}data/landmarks.json`;
const OUT_FILE = `${ROOT}data/landmark-photos.json`;
const PHOTO_DIR = `${ROOT}data/photos`;
const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'santa-observer-photo-generator (dev script)';

/** Largest shipped file (spec FR-011). */
export const MAX_PHOTO_BYTES = 80 * 1024;
/** Width of the Commons thumbnail the crop starts from. */
const SOURCE_WIDTH = 1280;

const FOCUS = ['centre', 'top', 'bottom', 'left', 'right'] as const;
type Focus = (typeof FOCUS)[number];

interface Pick {
  landmark: string;
  file: string | null;
  alt?: string;
  focus?: Focus;
  authorOverride?: string;
  reason?: string;
}

interface CommonsFile {
  thumbUrl: string;
  licenceShortName: string | undefined;
  artist: string | undefined;
  credit: string | undefined;
  templates: string[];
}

const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

async function getJson(params: Record<string, string>): Promise<unknown> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString()}`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (response.ok) return response.json();
    if (attempt >= 8) throw new Error(`Commons API: HTTP ${String(response.status)} for ${url}`);
    // Commons rate-limits with 429 and says how long to wait.
    const retryAfter = Number(response.headers.get('retry-after')) || 0;
    await sleep(Math.max(retryAfter * 1000, 5000 * (attempt + 1)));
  }
}

interface ApiPage {
  missing?: boolean;
  templates?: { title: string }[];
  imageinfo?: {
    thumburl?: string;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }[];
}

async function commonsFile(file: string): Promise<CommonsFile> {
  const body = (await getJson({
    action: 'query',
    titles: `File:${file}`,
    prop: 'imageinfo|templates',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(SOURCE_WIDTH),
    iiextmetadatafilter: 'LicenseShortName|Artist|Credit',
    tlnamespace: '10',
    tllimit: 'max',
  })) as { query?: { pages?: ApiPage[] } };
  const page = body.query?.pages?.[0];
  const info = page?.imageinfo?.[0];
  if (!page || page.missing || !info?.thumburl) throw new Error(`Commons file not found: ${file}`);
  const meta = info.extmetadata ?? {};
  return {
    thumbUrl: info.thumburl,
    licenceShortName: meta.LicenseShortName?.value,
    artist: meta.Artist?.value,
    credit: meta.Credit?.value,
    templates: (page.templates ?? []).map((t) => t.title.replace(/^Template:/, '')),
  };
}

async function download(url: string, landmark: string): Promise<Buffer> {
  mkdirSync(CACHE, { recursive: true });
  const name = `${landmark}-${encodeURIComponent(url).slice(-60).replace(/%/g, '')}`;
  const cached = `${CACHE}/${name}`;
  if (existsSync(cached)) return readFileSync(cached);
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer());
      writeFileSync(cached, bytes);
      return bytes;
    }
    if (attempt >= 8) throw new Error(`Download failed: HTTP ${String(response.status)} ${url}`);
    const retryAfter = Number(response.headers.get('retry-after')) || 0;
    await sleep(Math.max(retryAfter * 1000, 5000 * (attempt + 1)));
  }
}

/** Crop to 3:2 around `focus`, 640 x 427, WebP at the highest quality that fits the budget. */
export async function encodePhoto(source: Buffer, focus: Focus): Promise<Buffer> {
  const cropped = await sharp(source)
    .rotate()
    .resize(PHOTO_WIDTH, PHOTO_HEIGHT, { fit: 'cover', position: focus })
    .toBuffer();
  for (let quality = 70; quality >= 50; quality -= 5) {
    const webp = await sharp(cropped).webp({ quality, effort: 6 }).toBuffer();
    if (webp.length <= MAX_PHOTO_BYTES) return webp;
  }
  throw new Error('Photo does not fit the 80 KB budget even at quality 50');
}

function readPicks(landmarks: readonly Landmark[]): Pick[] {
  const picks = JSON.parse(readFileSync(PICKS_FILE, 'utf8')) as Pick[];
  const ids = new Set(landmarks.map((l) => l.id));
  const seen = new Set<string>();
  for (const pick of picks) {
    if (!ids.has(pick.landmark)) throw new Error(`Unknown landmark in picks: ${pick.landmark}`);
    if (seen.has(pick.landmark)) throw new Error(`Landmark picked twice: ${pick.landmark}`);
    seen.add(pick.landmark);
    if (pick.focus !== undefined && !FOCUS.includes(pick.focus)) {
      throw new Error(`Bad focus for ${pick.landmark}: ${pick.focus}`);
    }
    if (pick.file === null && !pick.reason) throw new Error(`No reason for ${pick.landmark}`);
  }
  const missing = [...ids].filter((id) => !seen.has(id));
  if (missing.length > 0) throw new Error(`Landmarks without a pick: ${missing.join(', ')}`);
  return picks;
}

async function photoFor(
  pick: Pick & { file: string },
): Promise<{ photo: LandmarkPhoto; webp: Buffer }> {
  const file = await commonsFile(pick.file);
  const licenceTag = classifyLicence(file.licenceShortName, file.templates);
  if (licenceTag === null) {
    throw new Error(
      `${pick.landmark}: licence of '${pick.file}' is not public domain worldwide or CC0 ` +
        `(${String(file.licenceShortName)}; ${licenceTemplates(file.templates).join(', ')})`,
    );
  }
  const author =
    pick.authorOverride ?? (cleanAuthor(file.artist) || cleanAuthor(file.credit) || '');
  if (!author) throw new Error(`${pick.landmark}: no author on '${pick.file}'; add authorOverride`);
  const webp = await encodePhoto(
    await download(file.thumbUrl, pick.landmark),
    pick.focus ?? 'centre',
  );
  console.log(`${pick.landmark}: ${licenceTag}, ${String(Math.round(webp.length / 1024))} KB`);
  const photo: LandmarkPhoto = {
    landmark: pick.landmark,
    author,
    licence: licenceForTag(licenceTag),
    licenceTag,
    sourceUrl: `${COMMONS_FILE_PAGE}${encodeURIComponent(pick.file.replace(/ /g, '_'))}`,
    alt: pick.alt ?? '',
    width: PHOTO_WIDTH,
    height: PHOTO_HEIGHT,
  };
  return { photo, webp };
}

async function main(): Promise<void> {
  const only = process.argv[2];
  const landmarks = JSON.parse(readFileSync(LANDMARKS_FILE, 'utf8')) as Landmark[];
  const picks = readPicks(landmarks);
  const previous: LandmarkPhotoData | undefined = existsSync(OUT_FILE)
    ? parseLandmarkPhotos(JSON.parse(readFileSync(OUT_FILE, 'utf8')))
    : undefined;
  if (only !== undefined && !picks.some((p) => p.landmark === only)) {
    throw new Error(`No pick for landmark '${only}'`);
  }
  mkdirSync(PHOTO_DIR, { recursive: true });

  const photos: LandmarkPhoto[] = [];
  const none: { landmark: string; reason: string }[] = [];
  const failures: string[] = [];
  // Images are written only once every pick passed, so an image never sits next to a stale credit.
  const images = new Map<string, Buffer>();
  for (const pick of picks) {
    if (pick.file === null) {
      none.push({ landmark: pick.landmark, reason: pick.reason ?? '' });
      continue;
    }
    const kept = previous?.photos.find((p) => p.landmark === pick.landmark);
    if (only !== undefined && only !== pick.landmark && kept) {
      photos.push(kept);
      continue;
    }
    try {
      const { photo, webp } = await photoFor({ ...pick, file: pick.file });
      photos.push(photo);
      images.set(photo.landmark, webp);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
    await sleep(1500);
  }
  // Report every refused pick at once and write nothing, so a bad pick is never shipped.
  if (failures.length > 0) {
    throw new Error(`${String(failures.length)} pick(s) refused:\n${failures.join('\n')}`);
  }

  const data = parseLandmarkPhotos({ version: 1, photos, none });
  for (const [landmark, webp] of images) writeFileSync(`${PHOTO_DIR}/${landmark}.webp`, webp);
  const wanted = new Set(data.photos.map((p) => `${p.landmark}.webp`));
  for (const name of readdirSync(PHOTO_DIR)) {
    if (!wanted.has(name)) rmSync(`${PHOTO_DIR}/${name}`);
  }
  const lines = (items: readonly unknown[]) => items.map((i) => JSON.stringify(i)).join(',\n');
  writeFileSync(
    OUT_FILE,
    `{"version":1,\n"photos":[\n${lines(data.photos)}\n],\n"none":[\n${lines(data.none)}\n]}\n`,
  );
  console.log(`Wrote ${String(data.photos.length)} photos, ${String(data.none.length)} without.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
