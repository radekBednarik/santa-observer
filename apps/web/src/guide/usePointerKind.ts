// Touch or mouse wording for the guide (specs/013 research R5): the primary pointer decides, so a
// touchscreen laptop with a mouse or trackpad gets mouse and keyboard wording.
import { useSyncExternalStore } from 'react';

const QUERY = '(pointer: coarse)';

function subscribe(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

export function pointerKind(): 'touch' | 'mouse' {
  if (typeof window.matchMedia !== 'function') return 'mouse';
  return window.matchMedia(QUERY).matches ? 'touch' : 'mouse';
}

export function usePointerKind(): 'touch' | 'mouse' {
  return useSyncExternalStore(subscribe, pointerKind, () => 'mouse');
}
