// Flat refreshment pictures (specs/016 FR-011, FR-016, FR-017): SVG data URLs like the gift
// pictures, so no asset files. Stand mugs (eggnog for Santa, cocoa for Ježíšek; fresh or used),
// the elf biplane and the angels, each with a variant whose dashed rope and basket hang down to
// the image's bottom edge: anchored at the gift-bringer, the rope ends at his marker.
import type { Bringer } from '@santa/core';

export type Drink = 'eggnog' | 'cocoa';
export const drinkOf = (bringer: Bringer): Drink => (bringer === 'jezisek' ? 'cocoa' : 'eggnog');

export const standIcon = (drink: Drink, used: boolean): string =>
  `stand-${drink}${used ? '-used' : ''}`;
export const helperIcon = (bringer: Bringer, rope: boolean): string =>
  `helper-${bringer === 'jezisek' ? 'angels' : 'plane'}${rope ? '-rope' : ''}`;

const OUTLINE = '#1a0d05';
const DRINK_COLOUR: Record<Drink, string> = { eggnog: '#f6e7b4', cocoa: '#6b3e26' };
const MUG_COLOUR: Record<Drink, string> = { eggnog: '#c8102e', cocoa: '#f4efe4' };

/** A steaming mug, 64×64; a used stand's mug is grey and cold (no steam). */
export function mugSvg(drink: Drink, used: boolean): string {
  const mug = used ? '#8b8f99' : MUG_COLOUR[drink];
  const liquid = used ? '#6d7079' : DRINK_COLOUR[drink];
  const steam = used
    ? ''
    : [
        '<g fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85">',
        '<path d="M24 18 C20 13 28 10 24 4"/>',
        '<path d="M34 18 C30 13 38 10 34 4"/>',
        '</g>',
      ].join('');
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    steam,
    `<g stroke="${OUTLINE}" stroke-width="2.5" stroke-linejoin="round">`,
    `<path d="M44 30 C58 30 58 48 44 48" fill="none" stroke-width="6"/>`,
    `<path d="M44 30 C58 30 58 48 44 48" fill="none" stroke="${mug}" stroke-width="3"/>`,
    `<path d="M12 22 L48 22 L45 58 L15 58 Z" fill="${mug}"/>`,
    `<ellipse cx="30" cy="23" rx="17" ry="4" fill="${liquid}"/>`,
    '</g>',
    used ? '' : '<rect x="15" y="38" width="30" height="4" fill="#ffffff" opacity="0.8"/>',
    '</svg>',
  ].join('');
}

const ROPE_END_Y = 96;

/** The basket on its rope, hanging from (32, fromY) to the bottom edge. */
function rope(fromY: number, drink: Drink): string {
  return [
    `<path d="M32 ${String(fromY)} L32 ${String(ROPE_END_Y - 12)}" stroke="#f4efe4" stroke-width="2" stroke-dasharray="4 3"/>`,
    `<path d="M22 ${String(ROPE_END_Y - 13)} L42 ${String(ROPE_END_Y - 13)} L39 ${String(ROPE_END_Y - 1)} L25 ${String(ROPE_END_Y - 1)} Z" fill="#b9823f" stroke="${OUTLINE}" stroke-width="2"/>`,
    `<circle cx="32" cy="${String(ROPE_END_Y - 15)}" r="3.5" fill="${DRINK_COLOUR[drink]}" stroke="${OUTLINE}" stroke-width="1.5"/>`,
  ].join('');
}

/** Small red-and-green biplane seen from the side, 64 wide, 96 tall with room for the rope. */
export function planeSvg(withRope: boolean): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="96" viewBox="0 0 64 96">',
    withRope ? rope(28, 'eggnog') : '',
    `<g stroke="${OUTLINE}" stroke-width="2" stroke-linejoin="round">`,
    '<rect x="8" y="6" width="44" height="5" rx="2" fill="#1f7a3a"/>',
    '<path d="M18 11 L20 20 M42 11 L40 20" stroke-width="2"/>',
    '<path d="M6 18 L50 18 Q58 18 58 23 Q58 28 50 28 L14 28 L4 22 Z" fill="#c8102e"/>',
    '<path d="M4 22 L2 12 L10 18 Z" fill="#1f7a3a"/>',
    '<rect x="10" y="24" width="40" height="5" rx="2" fill="#1f7a3a"/>',
    '<rect x="58" y="15" width="3" height="16" rx="1" fill="#d9d2c0"/>',
    '<circle cx="34" cy="15" r="4" fill="#2e8b57"/>',
    '<path d="M31 12 L34 4 L37 12 Z" fill="#c8102e"/>',
    '</g>',
    '</svg>',
  ].join('');
}

/** Two little angels side by side, 64 wide, 96 tall with room for the basket. */
export function angelsSvg(withRope: boolean): string {
  const angel = (x: number) =>
    [
      `<path d="M${String(x - 9)} 14 Q${String(x - 16)} 4 ${String(x - 4)} 10 Z" fill="#ffffff"/>`,
      `<path d="M${String(x + 9)} 14 Q${String(x + 16)} 4 ${String(x + 4)} 10 Z" fill="#ffffff"/>`,
      `<path d="M${String(x - 6)} 28 L${String(x)} 12 L${String(x + 6)} 28 Z" fill="#f1f3fa"/>`,
      `<circle cx="${String(x)}" cy="10" r="4" fill="#f3cfae"/>`,
      `<ellipse cx="${String(x)}" cy="4" rx="5" ry="1.8" fill="none" stroke="#ffd76a" stroke-width="2"/>`,
    ].join('');
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="96" viewBox="0 0 64 96">',
    withRope ? rope(28, 'cocoa') : '',
    `<g stroke="${OUTLINE}" stroke-width="1.5" stroke-linejoin="round">`,
    angel(18),
    angel(46),
    '</g>',
    '<path d="M18 26 L32 30 L46 26" fill="none" stroke="#ffd76a" stroke-width="2"/>',
    '</svg>',
  ].join('');
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Every refreshment picture as `{ id, url }`, for `addImage` (pixel ratio 2). */
export function refreshmentIconSources(): { id: string; url: string }[] {
  const list: { id: string; url: string }[] = [];
  for (const drink of ['eggnog', 'cocoa'] as const) {
    for (const used of [false, true]) {
      list.push({ id: standIcon(drink, used), url: dataUrl(mugSvg(drink, used)) });
    }
  }
  for (const rope of [false, true]) {
    list.push({ id: helperIcon('santa', rope), url: dataUrl(planeSvg(rope)) });
    list.push({ id: helperIcon('jezisek', rope), url: dataUrl(angelsSvg(rope)) });
  }
  return list;
}
