// The festive palette (specs/011 FR-021, research R7). The same values are the CSS custom
// properties in styles/app.css; this copy lets a test check every text/background pair against
// WCAG AA (FR-028), so a colour change cannot quietly make text unreadable.
export const PALETTE = {
  /** Night sky behind everything. */
  night: '#0b1a2e',
  /** Deep pine panels. */
  panel: '#0f2a1d',
  /** Raised controls on panels. */
  control: '#173d29',
  text: '#fff8ec',
  muted: '#d9cdb8',
  gold: '#ffd166',
  /** Holly-berry red: pressed buttons and decoration. */
  red: '#b3122a',
  green: '#1d6b35',
  snow: '#ffffff',
} as const;

export type PaletteKey = keyof typeof PALETTE;

/**
 * Ježíšek's gentle sacral palette (specs/012 FR-020): deep night blue, white and gold. Same keys
 * as PALETTE, so the same text pairs are checked; `red` is the pressed-button colour (deep gold
 * brown) and `green` the second accent (dusk blue). The values are the
 * `:root[data-bringer='jezisek']` overrides in styles/app.css.
 */
export const SACRAL_PALETTE: Readonly<Record<PaletteKey, string>> = {
  night: '#0a1430',
  panel: '#12204a',
  control: '#1b2d63',
  text: '#fffdf6',
  muted: '#d8dcef',
  gold: '#ffd166',
  red: '#7a4e00',
  green: '#2a3f7a',
  snow: '#ffffff',
};

/** Foreground/background pairs that carry text in the interface. */
export const TEXT_PAIRS: readonly (readonly [PaletteKey, PaletteKey])[] = [
  ['text', 'night'],
  ['text', 'panel'],
  ['text', 'control'],
  ['muted', 'night'],
  ['muted', 'panel'],
  ['muted', 'control'],
  ['gold', 'night'],
  ['gold', 'panel'],
  ['gold', 'control'],
  ['text', 'red'],
  ['text', 'green'],
  ['snow', 'red'],
];

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 0xff) +
    0.7152 * channel((n >> 8) & 0xff) +
    0.0722 * channel(n & 0xff)
  );
}

/** WCAG contrast ratio of two #rrggbb colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
