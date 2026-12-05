import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from './store.ts';

afterEach(() => {
  useAppStore.setState(initialAppState);
});

describe('app store', () => {
  it('replaces a notice with the same id instead of stacking it', () => {
    const store = useAppStore.getState();
    store.pushNotice({ id: 'tiles', message: 'Map tiles could not be loaded.' });
    store.pushNotice({ id: 'time', message: 'Time not verified.' });
    store.pushNotice({ id: 'tiles', message: 'Still no map tiles.' });
    expect(useAppStore.getState().notices).toEqual([
      { id: 'time', message: 'Time not verified.' },
      { id: 'tiles', message: 'Still no map tiles.' },
    ]);
    useAppStore.getState().dismissNotice('time');
    expect(useAppStore.getState().notices.map((n) => n.id)).toEqual(['tiles']);
  });

  it('forces the 2D view when WebGL2 is unsupported', () => {
    useAppStore.getState().setView('3d');
    useAppStore.getState().setWebgl2Supported(false);
    expect(useAppStore.getState()).toMatchObject({ view: '2d', webgl2Supported: false });
  });

  it('refuses to select 3D once WebGL2 is known to be unsupported', () => {
    useAppStore.getState().setWebgl2Supported(false);
    useAppStore.getState().setView('3d');
    expect(useAppStore.getState().view).toBe('2d');
  });

  it('keeps the chosen view when WebGL2 is supported', () => {
    useAppStore.getState().setView('3d');
    useAppStore.getState().setWebgl2Supported(true);
    expect(useAppStore.getState().view).toBe('3d');
  });

  describe('view switching (US2)', () => {
    afterEach(() => {
      localStorage.clear();
    });

    it('keeps follow mode and the selected stop when switching views', () => {
      useAppStore.setState({ follow: false, selectedStopIndex: 12, webgl2Supported: true });
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState()).toMatchObject({
        view: '3d',
        follow: false,
        selectedStopIndex: 12,
      });
      useAppStore.getState().setView('2d');
      expect(useAppStore.getState()).toMatchObject({
        view: '2d',
        follow: false,
        selectedStopIndex: 12,
      });
    });

    it('stays in 2D and explains why when 3D is requested but unsupported', () => {
      useAppStore.getState().setWebgl2Supported(false);
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState().view).toBe('2d');
      expect(useAppStore.getState().notices.map((n) => n.id)).toContain('globe-unsupported');
    });

    it('persists the view choice to localStorage (santa-observer:prefs:v1)', () => {
      useAppStore.setState({ webgl2Supported: true });
      useAppStore.getState().setView('3d');
      const stored = JSON.parse(localStorage.getItem('santa-observer:prefs:v1') ?? '{}') as {
        view?: string;
      };
      expect(stored.view).toBe('3d');
    });
  });
});
