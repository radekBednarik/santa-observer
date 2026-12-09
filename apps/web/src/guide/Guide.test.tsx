import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { PREFERENCES_KEY } from '../services/preferences.ts';
import { GuideButton, GuideDialog } from './Guide.tsx';
import { GUIDE_KEY, GUIDE_VERSION } from './guideStorage.ts';

beforeEach(() => {
  localStorage.clear();
  // A map device in live mode before the first journey snapshot: pages welcome, map, follow,
  // location, settings.
  useAppStore.setState({ ...initialAppState, webgl2Supported: true });
});

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

const dialog = () => screen.getByTestId<HTMLDialogElement>('guide');
const progress = () => screen.getByTestId('guide-progress').textContent;

function renderOpen(trigger: 'auto' | 'button' = 'auto') {
  render(
    <>
      <GuideButton />
      <GuideDialog />
    </>,
  );
  act(() => {
    useAppStore.getState().openGuide(trigger);
  });
}

describe('GuideDialog', () => {
  it('is closed until opened, then shows the first page with focus on its heading (FR-002, FR-008)', () => {
    render(<GuideDialog />);
    expect(dialog().open).toBe(false);
    act(() => {
      useAppStore.getState().openGuide('auto');
    });
    expect(dialog().open).toBe(true);
    const heading = screen.getByRole('heading', { name: 'Welcome' });
    expect(document.activeElement).toBe(heading);
    expect(dialog().getAttribute('aria-labelledby')).toBe(heading.id);
    expect(progress()).toBe('1 of 5');
    expect(screen.queryByTestId('guide-back')).toBeNull();
  });

  it('steps with Next and Back, moving focus and the dialog name (FR-007, FR-008)', () => {
    renderOpen();
    fireEvent.click(screen.getByTestId('guide-next'));
    const heading = screen.getByRole('heading', { name: 'Moving the map' });
    expect(document.activeElement).toBe(heading);
    expect(dialog().getAttribute('aria-labelledby')).toBe(heading.id);
    expect(progress()).toBe('2 of 5');
    fireEvent.click(screen.getByTestId('guide-back'));
    expect(screen.getByRole('heading', { name: 'Welcome' })).toBeTruthy();
    expect(progress()).toBe('1 of 5');
  });

  it('offers Done instead of Next on the last page and × on every page (FR-003)', () => {
    renderOpen();
    for (let page = 1; page <= 5; page++) {
      expect(screen.getByRole('button', { name: 'Close guide' })).toBeTruthy();
      if (page < 5) fireEvent.click(screen.getByTestId('guide-next'));
    }
    expect(progress()).toBe('5 of 5');
    expect(screen.queryByTestId('guide-next')).toBeNull();
    fireEvent.click(screen.getByTestId('guide-done'));
    expect(dialog().open).toBe(false);
    expect(useAppStore.getState().guideOpen).toBe(false);
  });

  it.each([
    ['×', () => fireEvent.click(screen.getByTestId('guide-close'))],
    [
      'Esc (the browser closes the dialog)',
      () => {
        dialog().close();
      },
    ],
    ['Done', () => fireEvent.click(screen.getByTestId('guide-done'))],
  ])(
    'remembers the version when closed with %s, leaving the preferences alone (FR-004, FR-017)',
    (_, closeIt) => {
      renderOpen();
      if (!screen.queryByTestId('guide-done'))
        for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('guide-next'));
      act(closeIt);
      expect(localStorage.getItem(GUIDE_KEY)).toBe(String(GUIDE_VERSION));
      expect(localStorage.getItem(PREFERENCES_KEY)).toBeNull();
      expect(useAppStore.getState().guideOpen).toBe(false);
    },
  );

  it('opens on the first page again after being closed on a later page', () => {
    renderOpen();
    fireEvent.click(screen.getByTestId('guide-next'));
    fireEvent.click(screen.getByTestId('guide-close'));
    act(() => {
      useAppStore.getState().openGuide('button');
    });
    expect(progress()).toBe('1 of 5');
  });

  it('stays open on the nearest page when the pages change under it (FR-015)', () => {
    useAppStore.setState({ mode: 'preview' });
    renderOpen();
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByTestId('guide-next'));
    expect(screen.getByRole('heading', { name: 'Preview' })).toBeTruthy();
    act(() => {
      useAppStore.setState({ mode: 'live' });
    });
    expect(dialog().open).toBe(true);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(progress()).toBe('5 of 5');
  });

  it('names Ježíšek when he is chosen (FR-013)', () => {
    useAppStore.setState({ bringer: 'jezisek' });
    renderOpen();
    fireEvent.click(screen.getByTestId('guide-next'));
    fireEvent.click(screen.getByTestId('guide-next'));
    expect(screen.getByRole('heading', { name: 'Following Ježíšek' })).toBeTruthy();
  });

  it('shows only the text-view pages without a map (FR-011)', () => {
    useAppStore.setState({ webgl2Supported: false });
    renderOpen();
    expect(progress()).toBe('1 of 3');
  });
});

describe('GuideButton (FR-005)', () => {
  it('is named "How to use" and opens the guide on its first page', () => {
    render(
      <>
        <GuideButton />
        <GuideDialog />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'How to use' }));
    expect(dialog().open).toBe(true);
    expect(progress()).toBe('1 of 5');
    expect(useAppStore.getState().guideTrigger).toBe('button');
  });

  it('gets focus back when the guide it opened closes', () => {
    renderOpen('button');
    fireEvent.click(screen.getByTestId('guide-close'));
    expect(document.activeElement).toBe(screen.getByTestId('guide-open'));
  });
});
