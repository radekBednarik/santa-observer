import { useEffect, type RefObject } from 'react';

/**
 * Elements currently publishing each property, oldest first. Panels can swap in separate commits
 * (a new one mounts before the old one unmounts), so the newest live owner's height wins and a
 * late cleanup must not remove a value another element still provides.
 */
const owners = new Map<string, HTMLElement[]>();

function publish(property: string): void {
  const root = document.documentElement;
  const current = owners.get(property)?.at(-1);
  if (current) {
    root.style.setProperty(property, `${String(current.getBoundingClientRect().height)}px`);
  } else {
    root.style.removeProperty(property);
  }
}

/**
 * Publish an element's height as a CSS custom property on the root while it is rendered, so other
 * overlays can make room for it. `rendered` must change whenever the element mounts or unmounts
 * (it re-subscribes only then, not on every snapshot update).
 */
export function usePublishedHeight(
  ref: RefObject<HTMLElement | null>,
  rendered: boolean,
  property: `--${string}`,
): void {
  useEffect(() => {
    const element = ref.current;
    if (!rendered || !element || typeof ResizeObserver === 'undefined') return;
    const list = owners.get(property) ?? [];
    owners.set(property, [...list, element]);
    const observer = new ResizeObserver(() => {
      if (owners.get(property)?.at(-1) === element) publish(property);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      owners.set(
        property,
        (owners.get(property) ?? []).filter((owner) => owner !== element),
      );
      publish(property);
    };
  }, [ref, rendered, property]);
}

/** --sheet-height: controls and the map attribution sit above the mobile bottom sheet. */
export function useSheetHeight(ref: RefObject<HTMLElement | null>, rendered: boolean): void {
  usePublishedHeight(ref, rendered, '--sheet-height');
}
