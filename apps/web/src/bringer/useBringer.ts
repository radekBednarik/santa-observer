import { useAppStore } from '../app/store.ts';
import { BRINGER_TEXT, type BringerText } from './bringer.ts';

/** The texts for the gift-bringer currently chosen (specs/012). */
export function useBringer(): Readonly<BringerText> {
  return BRINGER_TEXT[useAppStore((s) => s.bringer)];
}
