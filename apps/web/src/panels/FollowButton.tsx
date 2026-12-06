import { useAppStore } from '../app/store.ts';

/**
 * Toggle for Follow Santa (FR-012). In 2D any user camera move also turns it off; on the globe
 * the visitor steers the camera while following and only this button stops it (specs/005).
 */
export function FollowButton() {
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
      Follow Santa
    </button>
  );
}
