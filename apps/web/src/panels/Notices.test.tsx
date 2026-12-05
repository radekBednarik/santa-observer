import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { MAP_NOTICE, Notices, TIME_NOTICE } from './Notices.tsx';

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('Notices', () => {
  it('lists notices and lets the visitor dismiss them', () => {
    useAppStore.getState().pushNotice(TIME_NOTICE);
    useAppStore.getState().pushNotice(MAP_NOTICE);
    render(<Notices />);
    expect(screen.getAllByRole('status')).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: /dismiss/i })[0]!);
    expect(useAppStore.getState().notices.map((n) => n.id)).toEqual(['map']);
  });

  it('renders nothing without notices', () => {
    const { container } = render(<Notices />);
    expect(container.textContent).toBe('');
  });
});
