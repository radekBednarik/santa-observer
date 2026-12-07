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
    file: 'reindeer.glb',
    title: 'Stag',
    author: 'Quaternius',
    sourceUrl: 'https://poly.pizza/m/tQdzbZ1Cmw',
    licence: 'CC0 1.0',
    changes: 'Only the Gallop clip kept; vertex data quantized; recoloured in the app.',
  },
  {
    file: '-',
    title: 'Sleigh, seated Santa, reins and gift sack',
    author: 'Santa Observer',
    sourceUrl: '',
    licence: 'Project-made',
    changes: '',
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
