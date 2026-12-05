// The committed route, for comparing what the UI shows with the data it is built from.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface E2EStop {
  id: string;
  name: string;
  gifts: number;
  lat: number;
  lon: number;
}

export const route = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../packages/route-data/data/route.json'), 'utf8'),
) as { stops: E2EStop[] };

/** Digits only, so locale-specific thousands separators do not matter. */
export const digits = (text: string | null) => Number((text ?? '').replace(/\D/g, ''));
