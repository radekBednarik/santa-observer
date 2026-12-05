import { useEffect } from 'react';
import { MapView } from '../map/MapView.tsx';
import { detectWebGL2 } from '../map/webgl.ts';
import { StatusView } from '../panels/StatusView.tsx';
import { createTimeSync } from '../services/timeSync.ts';
import { createTicker } from './ticker.ts';
import { useAppStore } from './store.ts';

// Ready state: trusted clock, frame ticker, and either the map or the text status view.
export function Main() {
  const route = useAppStore((s) => s.route);
  const config = useAppStore((s) => s.config);
  const webgl2Supported = useAppStore((s) => s.webgl2Supported);

  useEffect(() => {
    useAppStore.getState().setWebgl2Supported(detectWebGL2());
  }, []);

  useEffect(() => {
    if (!route) return;
    const timeSync = createTimeSync();
    const ticker = createTicker({
      route,
      clock: timeSync.clock,
      isTrusted: () => timeSync.clock.isTrusted,
      onTick: () => {
        timeSync.tick();
      },
      onSnapshot: (state) => {
        useAppStore.getState().setSnapshot(state);
      },
    });
    let disposed = false;
    // Show Santa only once server time is known (FR-006); a total failure falls back to the
    // device clock after the sync attempt completes.
    const unsubscribe = timeSync.onSync(() => {
      ticker.refresh();
    });
    timeSync.start();
    void timeSync.firstSync.then(() => {
      if (!disposed) ticker.start();
    });
    return () => {
      disposed = true;
      unsubscribe();
      ticker.stop();
      timeSync.stop();
    };
  }, [route]);

  return (
    <main className="app" data-testid="app-ready">
      {webgl2Supported === false && <StatusView />}
      {webgl2Supported === true && config && <MapView config={config} />}
    </main>
  );
}
