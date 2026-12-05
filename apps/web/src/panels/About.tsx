// About and attributions (FR-021): route data source and licence, map data credit, route version.
import { useRef } from 'react';
import { useAppStore } from '../app/store.ts';

export function About() {
  const route = useAppStore((s) => s.route);
  const config = useAppStore((s) => s.config);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  if (!route || !config) return null;
  const openFreeMap = /openfreemap/i.test(config.attribution);

  return (
    <>
      <button
        type="button"
        className="pill-button about-button"
        data-testid="about-open"
        onClick={() => {
          dialog.current?.showModal();
          // Start at the top: the Close button (the first focusable element) is at the bottom.
          heading.current?.focus();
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
        <h2 id="about-title" ref={heading} tabIndex={-1}>
          About Santa Observer
        </h2>
        <p>
          Follow Santa&apos;s Christmas Eve journey around the world, live on a 2D map or a 3D
          globe. Santa visits every place around its local midnight.
        </p>
        <h3>Data and credits</h3>
        <ul>
          <li data-testid="about-route">
            {route.attribution} The stops were selected and transformed from{' '}
            <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">
              GeoNames
            </a>{' '}
            data under the{' '}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY 4.0 licence
            </a>
            .
          </li>
          <li data-testid="about-map">
            Map: {config.attribution}. Map data ©{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
            >
              OpenStreetMap contributors
            </a>
            , schema ©{' '}
            <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">
              OpenMapTiles
            </a>
            {openFreeMap && (
              <>
                , tiles by{' '}
                <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">
                  OpenFreeMap
                </a>
              </>
            )}
            .
          </li>
          <li>Route version {route.routeVersion}</li>
        </ul>
        <p className="about-privacy">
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
