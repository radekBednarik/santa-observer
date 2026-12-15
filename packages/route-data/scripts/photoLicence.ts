// Licence classification of Wikimedia Commons files for landmark photos (specs/021 research R2).
// Fails safe: a file passes only when every licence template on it is allowlisted.
import { isAllowedLicenceTag } from '@santa/core';

/** Names that look like licence templates; anything matching must be allowlisted. */
const LICENCE_LIKE = /^(pd-|cc-|cc0|gfdl|fal\b|attribution|copyrighted|ogl|licen[cs]e)/i;

/** Layout and text helpers that licence templates transclude; they carry no licence. */
const HELPERS = new Set([
  'pd-layout',
  'cc-layout',
  'cc-country-flags',
  'cc-pd-mark-footer',
  'license template tag',
  'licensereview',
  'license migration',
]);

const CC0 = /^(cc-zero|cc0)$/i;

/**
 * The allowlisted licence template of a Commons file, or null when the file must not be used.
 * `templates` are template names without the `Template:` prefix; subpages (`X/layout`) are
 * folded into their template.
 */
/** The licence-like templates of a file (helpers dropped), for error messages and checks. */
export function licenceTemplates(templates: readonly string[]): string[] {
  const names = new Set(templates.map((t) => t.split('/')[0] ?? t));
  return [...names].filter(
    (name) =>
      LICENCE_LIKE.test(name) &&
      !HELPERS.has(name.toLowerCase()) &&
      !/-(text|warning)$/i.test(name),
  );
}

export function classifyLicence(
  shortName: string | undefined,
  templates: readonly string[],
): string | null {
  if (shortName !== 'Public domain' && shortName !== 'CC0') return null;
  const licences = licenceTemplates(templates);
  const hasOld100 = licences.some((name) => /^pd-old-100$/i.test(name));
  const allowed: string[] = [];
  for (const name of licences) {
    // PD-Art (a faithful photo of a 2D artwork) is only as free as the artwork's own tag.
    if (/^pd-art$/i.test(name) && hasOld100) continue;
    if (!isAllowedLicenceTag(name)) return null;
    allowed.push(name);
  }
  return allowed.find((name) => CC0.test(name)) ?? allowed[0] ?? null;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Plain-text author from Commons' HTML `Artist` field, at most 120 chars. */
export function cleanAuthor(html: string | undefined): string {
  if (!html) return '';
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|[a-z]+);/gi, (match, code: string) =>
      code.startsWith('#')
        ? String.fromCodePoint(Number(code.slice(1)))
        : (ENTITIES[code.toLowerCase()] ?? match),
    )
    .replace(/[<>]/g, '')
    // Commons user links: "Name ( talk · contribs )".
    .replace(/\(\s*talk\s*·\s*contribs\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, 120).trim();
}
