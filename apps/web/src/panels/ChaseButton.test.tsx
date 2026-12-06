import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { ChaseButton } from './ChaseButton.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
});

describe('ChaseButton (specs/005)', () => {
  it('is a toggle named "Behind Santa", off by default, on the globe (FR-009, FR-012)', () => {
    useAppStore.setState({ view: '3d' });
    render(<ChaseButton />);
    const button = screen.getByRole('button', { name: 'Behind Santa' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('turns the chase view and following on, and off again', () => {
    useAppStore.setState({ view: '3d', follow: false });
    render(<ChaseButton />);
    fireEvent.click(screen.getByTestId('chase-button'));
    expect(useAppStore.getState()).toMatchObject({ chase: true, follow: true });
    expect(screen.getByTestId('chase-button').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('chase-button'));
    expect(useAppStore.getState()).toMatchObject({ chase: false, follow: true });
  });

  it('is not shown on the 2D map (US3 scenario 7)', () => {
    useAppStore.setState({ view: '2d', chase: true });
    render(<ChaseButton />);
    expect(screen.queryByTestId('chase-button')).toBeNull();
  });
});
