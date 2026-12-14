import { useEffect } from 'react';
import type { Bringer } from '@santa/core';
import { loadConfig } from '../services/config.ts';
import { loadAppRoute } from '../services/routeLoader.ts';
import { useAppStore, type LoadError } from './store.ts';
import { Main } from './Main.tsx';
import { BRINGER_TEXT } from '../bringer/bringer.ts';
import { usePlaces } from '../geo/usePlaces.ts';

const ERROR_MESSAGES: Record<Bringer, Record<LoadError, { title: string; body: string }>> = {
  santa: {
    invalid: {
      title: "Santa's route got tangled",
      body: 'The route data could not be read. Please try again later.',
    },
    unavailable: {
      title: "We can't reach the North Pole",
      body: 'The route could not be loaded. Check your connection and reload the page.',
    },
  },
  jezisek: {
    invalid: {
      title: `${BRINGER_TEXT.jezisek.possessive} route got tangled`,
      body: 'The route data could not be read. Please try again later.',
    },
    unavailable: {
      title: `We can't load ${BRINGER_TEXT.jezisek.possessive} route`,
      body: 'The route could not be loaded. Check your connection and reload the page.',
    },
  },
};

/** What the loading screen says while the route loads (specs/012 SC-006). */
const LOADING: Record<Bringer, string> = {
  santa: "Getting Santa's sleigh ready…",
  jezisek: 'Ježíšek is on his way…',
};

export function App() {
  const status = useAppStore((s) => s.status);
  const loadError = useAppStore((s) => s.loadError);
  const bringer = useAppStore((s) => s.bringer);
  // Place names load once the journey is on screen, never ahead of it (specs/020 SC-006).
  usePlaces(status === 'ready');

  // The interface theme follows the chosen gift-bringer from the first paint (specs/012 FR-020).
  useEffect(() => {
    document.documentElement.dataset.bringer = bringer;
  }, [bringer]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadConfig(), loadAppRoute()])
      .then(([config, result]) => {
        if (cancelled) return;
        const store = useAppStore.getState();
        if (result.ok) store.ready(result.route, config);
        else store.fail(result.reason);
      })
      .catch((error: unknown) => {
        console.error('Startup failed:', error);
        if (!cancelled) useAppStore.getState().fail('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'loading') {
    return (
      <main className="screen" aria-busy="true">
        <p role="status">{LOADING[bringer]}</p>
      </main>
    );
  }

  if (status === 'error') {
    const message = ERROR_MESSAGES[bringer][loadError ?? 'unavailable'];
    return (
      <main className="screen">
        <div role="alert">
          <h1>{message.title}</h1>
          <p>{message.body}</p>
        </div>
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
