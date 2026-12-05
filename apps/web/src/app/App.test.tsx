import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';
import { initialAppState, useAppStore } from './store.ts';

const routeJson = readFileSync(
  join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
  'utf8',
);

function stubFetch(routeBody: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === `${import.meta.env.BASE_URL}config.json`)
        return Promise.resolve(new Response('{}'));
      if (routeBody === null) return Promise.reject(new TypeError('offline'));
      return Promise.resolve(new Response(routeBody));
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAppStore.setState(initialAppState);
});

describe('App shell', () => {
  it('shows a loading screen, then the app once the route is loaded', async () => {
    stubFetch(routeJson);
    render(<App />);
    expect(screen.getByText(/getting santa/i)).toBeTruthy();
    expect(await screen.findByTestId('app-ready')).toBeTruthy();
    expect(useAppStore.getState().route?.stops.length).toBeGreaterThan(200);
  });

  it('shows a friendly error screen for an invalid route', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch(JSON.stringify({ schemaVersion: 7 }));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/route got tangled/i);
  });

  it('shows a friendly error screen when the route cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch(null);
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/north pole/i);
  });
});
