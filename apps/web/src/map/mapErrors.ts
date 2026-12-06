// Report map loading problems once per kind as non-blocking notices: basemap resources (tiles,
// style, glyphs) and, separately, satellite imagery (specs/004 FR-012).
import { SATELLITE_SOURCE } from './style.ts';

/** MapLibre error event; tile-source errors carry the id of their source. */
export interface MapErrorEvent {
  error?: unknown;
  sourceId?: string;
}

export interface ErrorEventMap {
  on(type: 'error', listener: (event: MapErrorEvent) => void): unknown;
  off(type: 'error', listener: (event: MapErrorEvent) => void): unknown;
}

export type MapErrorKind = 'map' | 'imagery';

/** Imagery tiles have their own source, so their failures are told apart (research R6). */
export function classifyMapError(event: MapErrorEvent): MapErrorKind {
  return event.sourceId === SATELLITE_SOURCE ? 'imagery' : 'map';
}

export function bindMapErrorNotice(
  map: ErrorEventMap,
  notify: (kind: MapErrorKind) => void,
): () => void {
  const notified = new Set<MapErrorKind>();
  const onError = (event: MapErrorEvent) => {
    const kind = classifyMapError(event);
    console.warn(`Map resource failed to load (${kind}):`, event.error);
    if (notified.has(kind)) return;
    notified.add(kind);
    notify(kind);
  };
  map.on('error', onError);
  return () => {
    map.off('error', onError);
  };
}
