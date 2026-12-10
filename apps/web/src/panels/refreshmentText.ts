// Words for the refreshments (specs/016 FR-018 to FR-020): one place for the panels and cards.
import type { Bringer, Refreshment, RefreshmentState, Route } from '@santa/core';
import type { BringerText } from '../bringer/bringer.ts';

/** The stand's elf name for Santa, its angel name for Ježíšek. */
export function standName(refreshment: Refreshment, bringer: Bringer): string {
  return refreshment.names?.[bringer] ?? 'a refreshment stand';
}

const place = (r: Refreshment, bringer: Bringer) =>
  r.country ? `${standName(r, bringer)}, ${r.country}` : standName(r, bringer);

/** "Refreshing at <stand>, <country>" or "<Drink> air drop"; null when not refreshing. */
export function refreshingHeadline(
  route: Route,
  state: RefreshmentState,
  bringer: Bringer,
  text: Readonly<BringerText>,
): string | null {
  const current = state.current;
  const r = current ? route.refreshments?.[current.index] : undefined;
  if (!r) return null;
  return r.kind === 'pit-stop'
    ? `Refreshing at ${place(r, bringer)}`
    : `${text.drinkCapital} air drop`;
}

/** "Pit stop at <stand>, <country>" or "Air drop"; null when none is left. */
export function nextRefreshmentLabel(
  route: Route,
  index: number | null,
  bringer: Bringer,
): string | null {
  const r = index === null ? undefined : route.refreshments?.[index];
  if (!r) return null;
  return r.kind === 'pit-stop' ? `Pit stop at ${place(r, bringer)}` : 'Air drop';
}

export const mugsLabel = (text: Readonly<BringerText>): string => `Mugs of ${text.drink}`;
