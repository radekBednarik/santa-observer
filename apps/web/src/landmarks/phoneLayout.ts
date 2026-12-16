// The app's phone layout (specs/022 research R6): the same query as every phone rule in app.css.
import { useSyncExternalStore } from 'react';

export const PHONE_QUERY = '(max-width: 600px), (max-height: 500px)';

const query = (): MediaQueryList | undefined =>
  typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : undefined;

function subscribe(onChange: () => void): () => void {
  const list = query();
  list?.addEventListener('change', onChange);
  return () => {
    list?.removeEventListener('change', onChange);
  };
}

export const isPhoneLayout = (): boolean => query()?.matches ?? false;

export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, isPhoneLayout, () => false);
}
