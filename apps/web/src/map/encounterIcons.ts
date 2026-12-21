// Flat encounter pictures (specs/024 FR-008): SVG data URLs like the refreshment pictures, so no
// asset files. One 64×64 picture per kind, shown beside the flat gift-bringer.
import { ENCOUNTER_KINDS, type EncounterKind } from '@santa/core';

export const encounterIcon = (kind: EncounterKind): string => `encounter-${kind}`;

const OUTLINE = '#1a0d05';
const open = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">';

const jet = (x: number, y: number) =>
  [
    `<path d="M${String(x - 14)} ${String(y + 4)} L${String(x + 12)} ${String(y)} L${String(x - 14)} ${String(y - 4)} Z" fill="#9aa4ae" stroke="${OUTLINE}" stroke-width="1.5"/>`,
    `<path d="M${String(x - 4)} ${String(y)} L${String(x - 12)} ${String(y + 9)} L${String(x - 12)} ${String(y - 9)} Z" fill="#5c6670" stroke="${OUTLINE}" stroke-width="1.5"/>`,
  ].join('');

const BODIES: Readonly<Record<EncounterKind, string>> = {
  // Three plain jets flying right, no markings, with red and green smoke.
  jets: [
    '<path d="M2 18 L22 18 M2 46 L22 46" stroke="#ff3b3b" stroke-width="4" stroke-linecap="round" opacity="0.8"/>',
    '<path d="M10 32 L30 32" stroke="#3bff6a" stroke-width="4" stroke-linecap="round" opacity="0.8"/>',
    jet(36, 18),
    jet(48, 32),
    jet(36, 46),
  ].join(''),
  ufo: [
    '<path d="M24 34 L8 62 L56 62 L40 34 Z" fill="#d8ff8a" opacity="0.55"/>',
    `<ellipse cx="32" cy="24" rx="12" ry="10" fill="#8affc1" stroke="${OUTLINE}" stroke-width="2"/>`,
    `<ellipse cx="32" cy="30" rx="28" ry="8" fill="#c9d1d9" stroke="${OUTLINE}" stroke-width="2.5"/>`,
    '<circle cx="16" cy="31" r="2.5" fill="#ff5a5a"/><circle cx="32" cy="33" r="2.5" fill="#ffd23a"/><circle cx="48" cy="31" r="2.5" fill="#5ab8ff"/>',
  ].join(''),
  parallel: [
    '<circle cx="32" cy="32" r="24" fill="#6a2cff" opacity="0.45"/>',
    `<circle cx="32" cy="32" r="24" fill="none" stroke="#b06cff" stroke-width="6"/>`,
    '<path d="M32 18 L34 28 L44 30 L34 33 L32 44 L30 33 L20 30 L30 28 Z" fill="#ffffff"/>',
  ].join(''),
  stork: [
    `<path d="M8 34 C14 24 30 22 40 28 L52 24 L62 26 L52 28 L44 34 C36 42 18 42 8 34 Z" fill="#f6f6f2" stroke="${OUTLINE}" stroke-width="2"/>`,
    `<path d="M20 30 L10 12 L30 28 Z" fill="#202020" stroke="${OUTLINE}" stroke-width="1.5"/>`,
    `<path d="M56 27 L56 40" stroke="#dddddd" stroke-width="1.5"/>`,
    `<ellipse cx="56" cy="46" rx="7" ry="6" fill="#f7c6d9" stroke="${OUTLINE}" stroke-width="2"/>`,
  ].join(''),
  station: [
    `<rect x="6" y="30" width="52" height="4" fill="#e8e8e8" stroke="${OUTLINE}" stroke-width="1.5"/>`,
    `<rect x="6" y="14" width="12" height="36" fill="#2a4fa8" stroke="${OUTLINE}" stroke-width="1.5"/>`,
    `<rect x="46" y="14" width="12" height="36" fill="#2a4fa8" stroke="${OUTLINE}" stroke-width="1.5"/>`,
    `<rect x="24" y="24" width="16" height="16" rx="3" fill="#e8e8e8" stroke="${OUTLINE}" stroke-width="2"/>`,
    '<circle cx="32" cy="46" r="4" fill="#ff3030"/>',
  ].join(''),
  // A V of seven geese seen from above, pointing right.
  geese: [0, 1, 2, 3, 4, 5, 6]
    .map((i) => {
      const k = Math.ceil(i / 2);
      const x = 52 - 10 * k;
      const y = 32 + (i === 0 ? 0 : (i % 2 === 0 ? 1 : -1) * 9 * k);
      return `<path d="M${String(x - 6)} ${String(y - 5)} L${String(x + 4)} ${String(y)} L${String(x - 6)} ${String(y + 5)}" fill="none" stroke="#5a4f44" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join(''),
  balloons: [
    '<path d="M18 36 L30 60 M32 34 L30 60 M46 36 L30 60" stroke="#dddddd" stroke-width="1.5"/>',
    `<ellipse cx="18" cy="24" rx="10" ry="12" fill="#e8303a" stroke="${OUTLINE}" stroke-width="2"/>`,
    `<ellipse cx="46" cy="24" rx="10" ry="12" fill="#2f8be8" stroke="${OUTLINE}" stroke-width="2"/>`,
    `<ellipse cx="32" cy="20" rx="10" ry="12" fill="#f2c230" stroke="${OUTLINE}" stroke-width="2"/>`,
  ].join(''),
};

export function encounterSvg(kind: EncounterKind): string {
  return `${open}${BODIES[kind]}</svg>`;
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Every encounter picture as `{ id, url }`, for `addImage`. */
export function encounterIconSources(): { id: string; url: string }[] {
  return ENCOUNTER_KINDS.map((kind) => ({
    id: encounterIcon(kind),
    url: dataUrl(encounterSvg(kind)),
  }));
}
