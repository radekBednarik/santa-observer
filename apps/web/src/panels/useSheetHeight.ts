import { useEffect, type RefObject } from 'react';

/**
 * Publish an element's height as a CSS custom property on the root while it is rendered, so other
 * overlays can make room for it. `rendered` must change whenever the element mounts or unmounts
 * (it re-subscribes only then, not on every 1 Hz update).
 */
export function usePublishedHeight(
  ref: RefObject<HTMLElement | null>,
  rendered: boolean,
  property: `--${string}`,
): void {
  useEffect(() => {
    const element = ref.current;
    if (!rendered || !element || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty(property, `${String(element.getBoundingClientRect().height)}px`);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty(property);
    };
  }, [ref, rendered, property]);
}

/** --sheet-height: controls and the map attribution sit above the mobile bottom sheet. */
export function useSheetHeight(ref: RefObject<HTMLElement | null>, rendered: boolean): void {
  usePublishedHeight(ref, rendered, '--sheet-height');
}
