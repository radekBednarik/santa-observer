// Report map loading problems (tiles, style, glyphs) once as a non-blocking notice.
export interface ErrorEventMap {
  on(type: 'error', listener: (event: { error?: unknown }) => void): unknown;
  off(type: 'error', listener: (event: { error?: unknown }) => void): unknown;
}

export function bindMapErrorNotice(map: ErrorEventMap, notify: () => void): () => void {
  let notified = false;
  const onError = (event: { error?: unknown }) => {
    console.warn('Map resource failed to load:', event.error);
    if (notified) return;
    notified = true;
    notify();
  };
  map.on('error', onError);
  return () => {
    map.off('error', onError);
  };
}
