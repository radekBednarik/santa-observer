import { useAppStore, type View } from '../app/store.ts';

const VIEWS: { view: View; label: string }[] = [
  { view: '2d', label: '2D map' },
  { view: '3d', label: '3D globe' },
];

/** One-click switch between the 2D map and the 3D globe (FR-011). */
export function ViewToggle() {
  const current = useAppStore((s) => s.view);
  return (
    <div className="view-toggle" role="group" aria-label="Map view">
      {VIEWS.map(({ view, label }) => (
        <button
          key={view}
          type="button"
          aria-pressed={current === view}
          data-testid={`view-${view}`}
          onClick={() => {
            useAppStore.getState().setView(view);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
