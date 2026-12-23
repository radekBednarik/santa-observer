import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { SoundButton } from './SoundButton.tsx';

/** Stand-in for the browser's AudioContext: only its presence is checked. */
function FakeAudioContext() {
  return undefined;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
  vi.unstubAllGlobals();
});

describe('SoundButton (specs/007 FR-009, specs/008 FR-007)', () => {
  it('is a toggle named "Bells and effects", on by default', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    render(<SoundButton />);
    const button = screen.getByRole('button', { name: 'Bells and effects' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('names the sleigh bells in its tooltip, never carols', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    render(<SoundButton />);
    const button = screen.getByTestId('sound-button');
    expect(button.getAttribute('title')).toBe('Sleigh bells and effects on');
    fireEvent.click(button);
    expect(screen.getByTestId('sound-button').getAttribute('title')).toBe(
      'Sleigh bells and effects off',
    );
  });

  it('turns sound off and on again', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    render(<SoundButton />);
    fireEvent.click(screen.getByTestId('sound-button'));
    expect(useAppStore.getState().sound).toBe(false);
    expect(screen.getByTestId('sound-button').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByTestId('sound-button'));
    expect(useAppStore.getState().sound).toBe(true);
  });

  it('is hidden when the browser cannot play audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    render(<SoundButton />);
    expect(screen.queryByTestId('sound-button')).toBeNull();
  });
});
