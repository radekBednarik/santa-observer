import { useEffect } from 'react';
import { loadConfig } from '../services/config.ts';
import { loadAppRoute } from '../services/routeLoader.ts';
import { useAppStore, type LoadError } from './store.ts';
import { Main } from './Main.tsx';

const ERROR_MESSAGES: Record<LoadError, { title: string; body: string }> = {
  invalid: {
    title: "Santa's route got tangled",
    body: 'The route data could not be read. Please try again later.',
  },
  unavailable: {
    title: "We can't reach the North Pole",
    body: 'The route could not be loaded. Check your connection and reload the page.',
  },
};

export function App() {
  const status = useAppStore((s) => s.status);
  const loadError = useAppStore((s) => s.loadError);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadConfig(), loadAppRoute()]).then(([config, result]) => {
      if (cancelled) return;
      const store = useAppStore.getState();
      if (result.ok) store.ready(result.route, config);
      else store.fail(result.reason);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'loading') {
    return (
      <main className="screen" aria-busy="true">
        <p>Getting Santa&apos;s sleigh ready…</p>
      </main>
    );
  }

  if (status === 'error') {
    const message = ERROR_MESSAGES[loadError ?? 'unavailable'];
    return (
      <main className="screen" role="alert">
        <h1>{message.title}</h1>
        <p>{message.body}</p>
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          Try again
        </button>
      </main>
    );
  }

  return <Main />;
}
