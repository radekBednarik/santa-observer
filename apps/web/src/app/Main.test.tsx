import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFixedClock, departureUtc, parseRoute, type TrustedClock } from '@santa/core';
import { initialAppState, useAppStore } from './store.ts';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { GUIDE_KEY, GUIDE_VERSION } from '../guide/guideStorage.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const T0 = departureUtc(route, 2026) + 3_600_000;

// Controllable TimeSync: the test decides when the first sync completes.
const control = vi.hoisted(() => ({
  resolveFirst: (): void => undefined,
  syncListeners: [] as (() => void)[],
  trusted: false,
  now: 0,
}));

vi.mock('../services/timeSync.ts', () => ({
  createTimeSync: () => {
    const firstSync = new Promise<void>((resolve) => {
      control.resolveFirst = resolve;
    });
    const clock = {
      now: () => control.now,
      sync: () => Promise.resolve(),
      get isTrusted() {
        return control.trusted;
      },
    } satisfies TrustedClock;
    return {
      clock,
      firstSync,
      start: () => undefined,
      stop: () => undefined,
      tick: () => undefined,
      onSync: (listener: () => void) => {
        control.syncListeners.push(listener);
        return () => {
          control.syncListeners = control.syncListeners.filter((l) => l !== listener);
        };
      },
    };
  },
}));

// The map is irrelevant here; keep the no-WebGL branch.
vi.mock('../map/webgl.ts', () => ({ detectWebGL2: () => false }));

const { Main } = await import('./Main.tsx');

beforeEach(() => {
  control.trusted = false;
  control.now = createFixedClock(T0).now();
  control.syncListeners = [];
  delete window.__SANTA_STATE__;
  useAppStore.setState({
    ...initialAppState,
    status: 'ready',
    baseRoute: route,
    route,
    config: DEFAULT_CONFIG,
  });
});

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('Main time gating', () => {
  it('shows no journey state until the first time sync completes', async () => {
    render(<Main />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.__SANTA_STATE__).toBeUndefined();
    expect(useAppStore.getState().snapshot).toBeNull();

    control.trusted = true;
    await act(async () => {
      control.resolveFirst();
      await Promise.resolve();
    });
    expect(window.__SANTA_STATE__?.trusted).toBe(true);
    expect(window.__SANTA_STATE__?.nowUtc).toBe(T0);
    expect(useAppStore.getState().snapshot?.phase).toBe('in-flight');
  });

  it('refreshes the state when a later sync lands', async () => {
    render(<Main />);
    control.trusted = true;
    await act(async () => {
      control.resolveFirst();
      await Promise.resolve();
    });
    control.now = T0 + 7_200_000;
    act(() => {
      for (const listener of control.syncListeners) listener();
    });
    expect(window.__SANTA_STATE__?.nowUtc).toBe(T0 + 7_200_000);
  });

  it('shows a "time not verified" notice after an untrusted sync and clears it when trusted', async () => {
    render(<Main />);
    control.trusted = false;
    await act(async () => {
      control.resolveFirst();
      await Promise.resolve();
    });
    act(() => {
      for (const listener of control.syncListeners) listener();
    });
    expect(useAppStore.getState().notices.map((n) => n.id)).toContain('time');
    control.trusted = true;
    act(() => {
      for (const listener of control.syncListeners) listener();
    });
    expect(useAppStore.getState().notices.map((n) => n.id)).not.toContain('time');
  });

  it('does not bring a dismissed time notice back on later untrusted syncs', async () => {
    render(<Main />);
    control.trusted = false;
    await act(async () => {
      control.resolveFirst();
      await Promise.resolve();
    });
    const fire = () => {
      act(() => {
        for (const listener of control.syncListeners) listener();
      });
    };
    fire();
    act(() => {
      useAppStore.getState().dismissNotice('time');
    });
    fire();
    fire();
    expect(useAppStore.getState().notices.map((n) => n.id)).not.toContain('time');
  });
});

describe('Main first-visit guide (specs/013)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('opens the guide by itself once the view is decided, when it was never seen (FR-001)', () => {
    render(<Main />);
    expect(useAppStore.getState().webgl2Supported).toBe(false);
    expect(useAppStore.getState()).toMatchObject({ guideOpen: true, guideTrigger: 'auto' });
  });

  it('opens it again for an older remembered version', () => {
    localStorage.setItem(GUIDE_KEY, String(GUIDE_VERSION - 1));
    render(<Main />);
    expect(useAppStore.getState().guideOpen).toBe(true);
  });

  it('does not open it when the current version was seen (FR-004)', () => {
    localStorage.setItem(GUIDE_KEY, String(GUIDE_VERSION));
    render(<Main />);
    expect(useAppStore.getState().guideOpen).toBe(false);
  });
});
