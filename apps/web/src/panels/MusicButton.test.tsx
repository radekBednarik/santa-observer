import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { MusicButton } from './MusicButton.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
  vi.unstubAllGlobals();
});

describe('MusicButton (specs/027 FR-008)', () => {
  it('turns the music off and on, leaving the bells and effects alone', () => {
    vi.stubGlobal('AudioContext', () => undefined);
    render(<MusicButton />);
    const button = screen.getByRole('button', { name: 'Music' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('title')).toBe('Music on');
    fireEvent.click(button);
    expect(useAppStore.getState()).toMatchObject({ music: false, sound: true });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('title')).toBe('Music off');
    fireEvent.click(button);
    expect(useAppStore.getState().music).toBe(true);
  });

  it('is hidden when the browser cannot play audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    render(<MusicButton />);
    expect(screen.queryByTestId('music-button')).toBeNull();
  });
});
