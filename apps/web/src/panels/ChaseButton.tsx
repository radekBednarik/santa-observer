import { useAppStore } from '../app/store.ts';
import { useBringer } from '../bringer/useBringer.ts';

/**
 * "Behind Santa" (specs/005 FR-009): the globe turns with Santa's direction of travel. Shown on
 * the globe only; turning it on also turns following on.
 */
export function ChaseButton() {
  const bringer = useBringer();
  const chase = useAppStore((s) => s.chase);
  const view = useAppStore((s) => s.view);
  if (view !== '3d') return null;
  return (
    <button
      type="button"
      className="chase-button"
      aria-pressed={chase}
      data-testid="chase-button"
      // The full name also when narrow phones show only "Behind" (its visible part).
      aria-label={`Behind ${bringer.name}`}
      onClick={() => {
        useAppStore.getState().setChase(!chase);
      }}
    >
      Behind<span className="chase-label-rest"> {bringer.name}</span>
    </button>
  );
}
