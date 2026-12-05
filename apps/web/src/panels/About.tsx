// About and attributions (FR-021): route data source and licence, map data credit, route version.
import { useRef } from 'react';
import { useAppStore } from '../app/store.ts';

export function About() {
  const route = useAppStore((s) => s.route);
  const config = useAppStore((s) => s.config);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!route || !config) return null;

  return (
    <>
      <button
        type="button"
        className="pill-button about-button"
        data-testid="about-open"
        onClick={() => {
          dialog.current?.showModal();
        }}
      >
        About
      </button>
      <dialog
        ref={dialog}
        className="about-dialog"
        data-testid="about"
        aria-labelledby="about-title"
      >
        <h2 id="about-title">About Santa Observer</h2>
        <p>
          Follow Santa&apos;s Christmas Eve journey around the world, live on a 2D map or a 3D
          globe. Santa visits every place around its local midnight.
        </p>
        <h3>Data and credits</h3>
        <ul>
          <li data-testid="about-route">{route.attribution}</li>
          <li data-testid="about-map">Map: {config.attribution}</li>
          <li>Route version {route.routeVersion}</li>
        </ul>
        <p className="hint">
          No sign-up and no tracking. If you share your location, it never leaves your device.
        </p>
        <form method="dialog">
          <button type="submit" className="pill-button">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}
