import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { SnowButton } from './SnowButton.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
});

describe('SnowButton (specs/011 FR-026)', () => {
  it('is a toggle named "Snowfall", on by default', () => {
    render(<SnowButton />);
    const button = screen.getByRole('button', { name: 'Snowfall' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('title')).toBe('Snowfall on');
  });

  it('turns snowfall off and on, and remembers the choice', () => {
    render(<SnowButton />);
    const button = screen.getByTestId('snow-button');
    fireEvent.click(button);
    expect(useAppStore.getState().snow).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('title')).toBe('Snowfall off');
    expect(JSON.parse(localStorage.getItem('santa-observer:prefs:v1') ?? '{}')).toHaveProperty(
      'snow',
      false,
    );
    fireEvent.click(button);
    expect(useAppStore.getState().snow).toBe(true);
  });
});
