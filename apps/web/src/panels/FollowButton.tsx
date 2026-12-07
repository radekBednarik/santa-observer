import { useAppStore } from '../app/store.ts';
import { useBringer } from '../bringer/useBringer.ts';

/**
 * Toggle for Follow Santa (FR-012). In 2D any user camera move also turns it off; on the globe
 * the visitor steers the camera while following and only this button stops it (specs/005).
 */
export function FollowButton() {
  const bringer = useBringer();
  const follow = useAppStore((s) => s.follow);
  return (
    <button
      type="button"
      className="follow-button"
      aria-pressed={follow}
      data-testid="follow-button"
      onClick={() => {
        useAppStore.getState().setFollow(!follow);
      }}
    >
      Follow {bringer.name}
    </button>
  );
}
