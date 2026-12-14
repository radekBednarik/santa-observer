// Fact card of the landmark tapped on the map (specs/020 FR-010, FR-016). Opening it moves no
// camera and leaves "Follow" as it is.
import { useEffect, useRef } from 'react';
import { useAppStore } from '../app/store.ts';

export function LandmarkCard() {
  const id = useAppStore((s) => s.selectedLandmark);
  const places = useAppStore((s) => s.places);
  const closeRef = useRef<HTMLButtonElement>(null);
  const landmark =
    id === null || places === 'loading' || places === 'failed'
      ? undefined
      : places.data.landmarks.find((l) => l.id === id);

  // Escape closes the card, unless it is closing a modal dialog on top (the guide, About).
  useEffect(() => {
    if (!landmark) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      useAppStore.getState().selectLandmark(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [landmark]);

  if (!landmark) return null;
  return (
    <section
      className="stop-details"
      data-testid="landmark-card"
      role="dialog"
      aria-label={`Landmark: ${landmark.name}`}
    >
      <button
        ref={closeRef}
        type="button"
        className="close"
        aria-label="Close"
        onClick={() => {
          useAppStore.getState().selectLandmark(null);
        }}
      >
        ×
      </button>
      <h2>{landmark.name}</h2>
      <p className="hint" data-testid="landmark-country">
        {landmark.country}
      </p>
      <p data-testid="landmark-fact">{landmark.fact}</p>
    </section>
  );
}
