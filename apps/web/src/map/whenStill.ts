/** The parts of the map used here. */
interface MovingMap {
  isMoving(): boolean;
  on(type: 'moveend', listener: () => void): unknown;
  off(type: 'moveend', listener: () => void): unknown;
}

/**
 * Run `act` once no gesture or animation moves the map: now, or when the running one ends. For
 * changes that resize the map (setPixelRatio), which make MapLibre drop the visitor's gesture: a
 * pinch would stop zooming until the fingers are lifted (specs/026 research R6). Returns a cancel.
 */
export function whenStill(map: MovingMap, act: () => void): () => void {
  if (!map.isMoving()) {
    act();
    return () => undefined;
  }
  const cancel = () => {
    map.off('moveend', onMoveEnd);
  };
  // Following ends moves of its own while a gesture goes on: only a still map counts.
  const onMoveEnd = () => {
    if (map.isMoving()) return;
    cancel();
    act();
  };
  map.on('moveend', onMoveEnd);
  return cancel;
}
