import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { AutoLandmarksButton } from './AutoLandmarksButton.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAppStore.setState(initialAppState);
});

describe('AutoLandmarksButton (specs/022 FR-007)', () => {
  it('turns automatic tiles off and on', () => {
    useAppStore.setState({ view: '3d' });
    render(<AutoLandmarksButton />);
    const button = screen.getByRole('button', { name: 'Automatic landmark tiles' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(useAppStore.getState().autoLandmarks).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('title')).toBe('Automatic landmark tiles off');
    fireEvent.click(button);
    expect(useAppStore.getState().autoLandmarks).toBe(true);
  });

  it('is there on the globe only', () => {
    useAppStore.setState({ view: '2d' });
    render(<AutoLandmarksButton />);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => {
      useAppStore.setState({ view: '3d' });
    });
    expect(screen.queryByRole('button')).not.toBeNull();
  });

  it('is not there in the phone layout (FR-015)', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    useAppStore.setState({ view: '3d' });
    render(<AutoLandmarksButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
