import { useEffect, type RefObject } from 'react';

/**
 * Publish a panel's height as --sheet-height while it is rendered, so controls and the map
 * attribution sit above the mobile bottom sheet. `rendered` must change whenever the panel
 * mounts or unmounts (it re-subscribes only then, not on every 1 Hz update).
 */
export function useSheetHeight(ref: RefObject<HTMLElement | null>, rendered: boolean): void {
  useEffect(() => {
    const element = ref.current;
    if (!rendered || !element || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty(
        '--sheet-height',
        `${String(element.getBoundingClientRect().height)}px`,
      );
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--sheet-height');
    };
  }, [ref, rendered]);
}
