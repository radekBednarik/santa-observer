# Contract: Quality Monitor and Page Observables

## `QualityMonitor` (apps/web/src/map/quality.ts)

Existing members unchanged (`quality`, `frame`, `pause`, `setReducedMotion`, `subscribe`). New:

```ts
/** The page is visible again: withdraw a slow-frame verdict and judge afresh after a warm-up. */
resume(): void;
```

- After `resume()`, `quality` is `'high'` unless reduced motion is preferred.
- Subscribers are called once with `'high'` if the quality changed.
- The window that starts with the next frame is not judged; the one after it is.

## Caller (apps/web/src/map/MapView.tsx)

On `visibilitychange`: `hidden` calls `pause()`; any other state calls `resume()`.

## Page observables (unchanged, used by e2e)

- `[data-testid="map"]` `data-quality`: `high` | `low`.
- `[data-testid="map"]` `data-model-animated`: `true` while the 3D team is drawn animated.
