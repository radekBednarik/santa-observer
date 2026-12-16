// Fact card of the landmark tapped on the map (specs/020 FR-010, FR-016), with its photo on top
// (specs/021). Opening it moves no camera and leaves "Follow" as it is. It may also open by itself
// (specs/022): then it is a plain region that never takes the focus.
import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../app/store.ts';
import { useLandmarkPhotos, type PhotoEntry } from '../geo/useLandmarkPhotos.ts';

/** The photo banner with its credit; not focusable and without a tap action (FR-010). */
function LandmarkPhoto({ entry, onError }: { entry: PhotoEntry; onError: () => void }) {
  const { photo, url } = entry;
  return (
    <figure className="landmark-photo" data-testid="landmark-photo">
      <img
        src={url}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        decoding="async"
        // The card is open and waiting for it: fetch it ahead of map tiles.
        fetchPriority="high"
        onError={onError}
      />
      <figcaption className="caption">
        <a
          href={photo.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="landmark-photo-credit"
        >
          Photo: {photo.author} · {photo.licence}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </figcaption>
    </figure>
  );
}

export function LandmarkCard() {
  const id = useAppStore((s) => s.selectedLandmark);
  const origin = useAppStore((s) => s.landmarkOrigin);
  const automatic = origin === 'auto';
  const places = useAppStore((s) => s.places);
  const photos = useLandmarkPhotos();
  // Landmarks whose image did not load: their card shows no photo (FR-006).
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const closeRef = useRef<HTMLButtonElement>(null);
  const landmark =
    id === null || places === 'loading' || places === 'failed'
      ? undefined
      : places.data.landmarks.find((l) => l.id === id);

  // Escape closes the card, unless it is closing a modal dialog on top (the guide, About).
  useEffect(() => {
    if (!landmark) return;
    if (!automatic) closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      useAppStore.getState().selectLandmark(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [landmark, automatic]);

  if (!landmark) return null;
  // Until the photos are known the frame is reserved, so the text never moves (FR-004).
  const pending = photos === 'loading';
  const entry =
    typeof photos === 'string' || broken.has(landmark.id) ? undefined : photos.get(landmark.id);
  const markBroken = () => {
    setBroken((ids) => new Set(ids).add(landmark.id));
  };
  return (
    <section
      className={`stop-details landmark-card${pending || entry ? ' has-photo' : ''}${
        // One the visitor took over stays where it opened.
        origin === 'visitor' ? '' : ' auto'
      }`}
      data-testid="landmark-card"
      data-origin={origin}
      role={automatic ? 'region' : 'dialog'}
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
      {pending && (
        <div className="landmark-photo" data-testid="landmark-photo-pending" aria-hidden="true">
          <div className="frame" />
          <p className="caption">&nbsp;</p>
        </div>
      )}
      {entry && <LandmarkPhoto key={landmark.id} entry={entry} onError={markBroken} />}
      <h2>{landmark.name}</h2>
      <p className="hint" data-testid="landmark-country">
        {landmark.country}
      </p>
      <p data-testid="landmark-fact">{landmark.fact}</p>
    </section>
  );
}
