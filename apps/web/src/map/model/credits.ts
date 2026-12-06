// Sources and licences of the 3D sleigh team (FR-014). Shown in the About dialog; kept in sync with
// assets/CREDITS.md and the model files by credits.test.ts.
export type AssetLicence = 'CC0 1.0' | 'Project-made';

export interface AssetCredit {
  /** File name in ./assets, or '-' for a piece the app makes itself. */
  file: string;
  title: string;
  author: string;
  sourceUrl: string;
  licence: AssetLicence;
  /** What was changed from the source. */
  changes: string;
}

/** All model files together may weigh at most 1 MB (FR-013, SC-004). */
export const MODEL_BUDGET_BYTES = 1_048_576;

export const ASSET_CREDITS: readonly AssetCredit[] = [
  {
    file: 'sleigh.glb',
    title: 'Sled (Holiday Kit 2.0)',
    author: 'Kenney',
    sourceUrl: 'https://kenney.nl/assets/holiday-kit',
    licence: 'CC0 1.0',
    changes: 'Texture embedded; vertex data quantized.',
  },
  {
    file: 'reindeer.glb',
    title: 'Stag',
    author: 'Quaternius',
    sourceUrl: 'https://poly.pizza/m/tQdzbZ1Cmw',
    licence: 'CC0 1.0',
    changes: 'Only the Gallop clip kept; vertex data quantized; recoloured in the app.',
  },
  {
    file: 'santa.glb',
    title: 'Santa Claus 2',
    author: 'Lyricsz',
    sourceUrl: 'https://opengameart.org/content/santa-claus-2',
    licence: 'CC0 1.0',
    changes: 'Vertex data quantized.',
  },
  {
    file: '-',
    title: "Rudolph's glowing nose",
    author: 'Santa Observer',
    sourceUrl: '',
    licence: 'Project-made',
    changes: '',
  },
];
