import { useAppStore } from '../app/store.ts';

/** Toggle for Follow Santa (FR-012); also turned off by any user camera move. */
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
      {follow ? 'Following Santa' : 'Follow Santa'}
    </button>
  );
}
