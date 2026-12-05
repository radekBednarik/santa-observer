// Non-blocking notices (FR-006 time trust, map load errors). Santa and the panels stay usable.
import { useAppStore } from '../app/store.ts';

export function Notices() {
  const notices = useAppStore((s) => s.notices);
  if (notices.length === 0) return null;
  return (
    <ul className="notices" aria-label="Notices">
      {notices.map((notice) => (
        <li key={notice.id} className="notice" role="status" data-testid={`notice-${notice.id}`}>
          <span>{notice.message}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => {
              useAppStore.getState().dismissNotice(notice.id);
            }}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}

export { MAP_NOTICE, TIME_NOTICE } from '../app/notices.ts';
