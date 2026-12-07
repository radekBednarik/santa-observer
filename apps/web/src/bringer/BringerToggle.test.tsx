import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { BringerToggle } from './BringerToggle.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
});

const radios = () => screen.getAllByRole('radio');
const checked = () => radios().map((r) => r.getAttribute('aria-checked'));

describe('BringerToggle (specs/012 FR-001, FR-004)', () => {
  it('is a "Gift-bringer" group of two options, Santa chosen by default', () => {
    render(<BringerToggle />);
    expect(screen.getByRole('radiogroup', { name: 'Gift-bringer' })).toBeTruthy();
    expect(radios().map((r) => r.textContent)).toEqual(['Santa', 'Ježíšek']);
    expect(checked()).toEqual(['true', 'false']);
    expect(screen.getByTestId('bringer-santa').tabIndex).toBe(0);
    expect(screen.getByTestId('bringer-jezisek').tabIndex).toBe(-1);
  });

  it('chooses Ježíšek with a click and back with a click', () => {
    render(<BringerToggle />);
    fireEvent.click(screen.getByTestId('bringer-jezisek'));
    expect(useAppStore.getState().bringer).toBe('jezisek');
    expect(checked()).toEqual(['false', 'true']);
    fireEvent.click(screen.getByTestId('bringer-santa'));
    expect(useAppStore.getState().bringer).toBe('santa');
  });

  it('moves the choice with the arrow keys and focuses it', () => {
    render(<BringerToggle />);
    fireEvent.keyDown(screen.getByTestId('bringer-santa'), { key: 'ArrowRight' });
    expect(useAppStore.getState().bringer).toBe('jezisek');
    expect(document.activeElement).toBe(screen.getByTestId('bringer-jezisek'));
    fireEvent.keyDown(screen.getByTestId('bringer-jezisek'), { key: 'ArrowLeft' });
    expect(useAppStore.getState().bringer).toBe('santa');
    fireEvent.keyDown(screen.getByTestId('bringer-santa'), { key: 'ArrowLeft' });
    expect(useAppStore.getState().bringer).toBe('jezisek');
  });

  it('follows the store', () => {
    useAppStore.setState({ bringer: 'jezisek' });
    render(<BringerToggle />);
    expect(checked()).toEqual(['false', 'true']);
  });
});
