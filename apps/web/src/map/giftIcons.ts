// Flat wrapped-gift pictures for visited cities (specs/011 FR-001): one 64×64 SVG per wrapping
// colour, seen slightly from above (front face, lighter lid, ribbon cross and a bow), with a dark
// outline so it reads on the night map and on satellite imagery alike.
import type { Bringer } from '@santa/core';
import { giftColours } from './giftMarkers.ts';

export const GIFT_ICON_PREFIX = 'gift-';
/** Ježíšek's softer gift pictures (specs/012 FR-014). */
export const SOFT_GIFT_ICON_PREFIX = 'gift-soft-';

export const giftIconPrefix = (bringer: Bringer): string =>
  bringer === 'jezisek' ? SOFT_GIFT_ICON_PREFIX : GIFT_ICON_PREFIX;

const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

/** Mix a colour towards white (amount > 0) or black (amount < 0). */
function shade(colour: number, amount: number): string {
  const channel = (shift: number) => {
    const value = (colour >> shift) & 0xff;
    const target = amount > 0 ? 255 : 0;
    return Math.round(value + (target - value) * Math.abs(amount));
  };
  return hex((channel(16) << 16) | (channel(8) << 8) | channel(0));
}

export function giftSvg(paper: number, ribbon: number): string {
  const front = hex(paper);
  const lid = shade(paper, 0.3);
  const side = shade(paper, -0.25);
  const band = hex(ribbon);
  const bandDark = shade(ribbon, -0.25);
  const outline = '#1a0d05';
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    `<g stroke="${outline}" stroke-width="2.5" stroke-linejoin="round">`,
    // Box: front face and lid (a lid drawn in perspective above the front).
    `<path d="M12 30 L52 30 L52 56 L12 56 Z" fill="${front}"/>`,
    `<path d="M8 22 L56 22 L56 31 L8 31 Z" fill="${lid}"/>`,
    `<path d="M52 31 L56 31 L56 22 L52 30 Z" fill="${side}" stroke="none"/>`,
    '</g>',
    // Ribbon cross.
    `<rect x="28" y="31" width="8" height="25" fill="${band}" stroke="${outline}" stroke-width="1.5"/>`,
    `<rect x="28" y="22" width="8" height="9" fill="${band}" stroke="${outline}" stroke-width="1.5"/>`,
    // Bow: two loops and a knot.
    `<g fill="${band}" stroke="${outline}" stroke-width="2" stroke-linejoin="round">`,
    '<path d="M32 21 C22 6 10 12 16 19 C19 22 26 22 32 21 Z"/>',
    '<path d="M32 21 C42 6 54 12 48 19 C45 22 38 22 32 21 Z"/>',
    `<circle cx="32" cy="20" r="4" fill="${bandDark}"/>`,
    '</g>',
    '</svg>',
  ].join('');
}

/** Image ids and data URLs of every gift picture of a gift-bringer, in colour index order. */
export function giftIconSources(bringer: Bringer = 'santa'): { id: string; url: string }[] {
  return giftColours(bringer).map(({ paper, ribbon }, index) => ({
    id: giftIconPrefix(bringer) + String(index),
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(giftSvg(paper, ribbon))}`,
  }));
}
