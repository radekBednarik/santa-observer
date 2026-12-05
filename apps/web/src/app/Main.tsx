import { useEffect } from 'react';
import { createTimeSync } from '../services/timeSync.ts';
import { createTicker } from './ticker.ts';
import { useAppStore } from './store.ts';

// Ready state: wires the trusted clock and the frame ticker; map and panels are added by later
// tasks.
export function Main() {
  const route = useAppStore((s) => s.route);

  useEffect(() => {
    if (!route) return;
    const timeSync = createTimeSync();
    const ticker = createTicker({
      route,
      clock: timeSync.clock,
      onTick: () => {
        timeSync.tick();
      },
      onSnapshot: (state) => {
        useAppStore.getState().setSnapshot(state);
      },
    });
    timeSync.start();
    ticker.start();
    return () => {
      ticker.stop();
      timeSync.stop();
    };
  }, [route]);

  return <main className="app" data-testid="app-ready" />;
}
