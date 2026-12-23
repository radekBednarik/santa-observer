// About and attributions (FR-021): route data source and licence, map data credit, route version.
import { useRef } from 'react';
import { useAppStore } from '../app/store.ts';
import { BELL_CREDIT, LITTLE_BELL_CREDIT } from '../audio/credits.ts';
import { MUSIC_CHANGES, MUSIC_LICENCE_URLS, MUSIC_TRACKS } from '../audio/musicTracks.ts';
import { ASSET_CREDITS } from '../map/model/credits.ts';
import { useLandmarkPhotos } from '../geo/useLandmarkPhotos.ts';
import { formatGifts } from './format.ts';
import { DEFAULT_CONFIG } from '../services/config.ts';

const DEFAULT_NIGHT_LIGHTS_ATTRIBUTION = DEFAULT_CONFIG.nightLightsAttribution;

/** Links for the map sources the configuration actually uses (FR-021: correct attribution). */
export function mapSourceLinks(tilesUrl: string, attribution: string) {
  const links: { href: string; label: string }[] = [];
  if (/openfreemap\.org/i.test(tilesUrl)) {
    links.push({ href: 'https://openfreemap.org/', label: 'OpenFreeMap' });
  }
  if (/openmaptiles/i.test(attribution)) {
    links.push({ href: 'https://openmaptiles.org/', label: 'OpenMapTiles' });
  }
  if (/openstreetmap|\bosm\b/i.test(attribution)) {
    links.push({
      href: 'https://www.openstreetmap.org/copyright',
      label: 'OpenStreetMap contributors',
    });
  }
  return links;
}

/** Links for the default satellite imagery (specs/004), only when the configuration uses it. */
export function imagerySourceLinks(imageryUrl: string) {
  if (!/tiles\.maps\.eox\.at\/.*s2cloudless/i.test(imageryUrl)) return [];
  return [
    { href: 'https://s2maps.eu/', label: 'Sentinel-2 cloudless' },
    { href: 'https://creativecommons.org/licenses/by-nc-sa/4.0/', label: 'CC BY-NC-SA 4.0' },
  ];
}

/** Credits of the landmark photos (specs/021 FR-009), loaded with the photos themselves. */
function PhotoCredits() {
  const photos = useLandmarkPhotos();
  const places = useAppStore((s) => s.places);
  if (photos === 'failed') return null;
  const nameOf = (id: string) =>
    (typeof places === 'string' ? undefined : places.data.landmarks.find((l) => l.id === id))
      ?.name ?? id;
  return (
    <li data-testid="about-photos">
      Landmark photos (public domain or CC0, from Wikimedia Commons):
      {photos === 'loading' ? (
        ' Loading…'
      ) : (
        <ul data-testid="photo-credits">
          {[...photos.values()].map(({ photo }) => (
            <li key={photo.landmark}>
              <ExternalLink href={photo.sourceUrl}>{nameOf(photo.landmark)}</ExternalLink> by{' '}
              {photo.author} ({photo.licence}).
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function About() {
  const bringer = useAppStore((s) => s.bringer);
  const route = useAppStore((s) => s.route);
  const config = useAppStore((s) => s.config);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  if (!route || !config) return null;
  const mapLinks = mapSourceLinks(config.tilesUrl, config.attribution);
  const imageryLinks = imagerySourceLinks(config.imageryUrl);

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
        {bringer === 'santa' ? (
          <p>
            Follow Santa&apos;s Christmas Eve journey around the world, live on a 2D map or a 3D
            globe. Santa visits every place around its local midnight.
          </p>
        ) : (
          <p data-testid="about-jezisek">
            Ježíšek is the Czech Christmas gift-bringer, the Christ Child, who brings gifts on
            Christmas Eve evening. Follow his journey around the world, live on a 2D map or a 3D
            globe: he visits every place around 6 in the evening local time, setting out from
            Bethlehem.
          </p>
        )}
        <h3>Data and credits</h3>
        <ul>
          <li data-testid="about-route">
            {route.attribution} Licence:{' '}
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">
              CC BY 4.0
            </ExternalLink>
            . The stops were selected and transformed from the original data.
          </li>
          <li data-testid="about-map">
            Map: {config.attribution.replace(/\.\s*$/, '')}.
            {mapLinks.length > 0 && (
              <>
                {' '}
                Sources:{' '}
                {mapLinks.map((link, i) => (
                  <span key={link.href}>
                    {i > 0 && ', '}
                    <ExternalLink href={link.href}>{link.label}</ExternalLink>
                  </span>
                ))}
                .
              </>
            )}
          </li>
          <li data-testid="about-imagery">
            Satellite imagery: {config.imageryAttribution.replace(/\.\s*$/, '')}.
            {imageryLinks.length > 0 && (
              <>
                {' '}
                Source:{' '}
                {imageryLinks.map((link, i) => (
                  <span key={link.href}>
                    {i > 0 && ', licence '}
                    <ExternalLink href={link.href}>{link.label}</ExternalLink>
                  </span>
                ))}
                .
              </>
            )}
          </li>
          <li data-testid="about-night-lights">
            Day and night: sun position computed in the app; city lights on the night side:{' '}
            {config.nightLightsAttribution.replace(/^Night lights:\s*/i, '').replace(/\.\s*$/, '')}
            {config.nightLightsAttribution === DEFAULT_NIGHT_LIGHTS_ATTRIBUTION && (
              <>
                {' '}
                (
                <ExternalLink href="https://earthobservatory.nasa.gov/features/NightLights">
                  NASA Earth Observatory
                </ExternalLink>
                , public domain)
              </>
            )}
            .
          </li>
          <li data-testid="about-sky">
            Night sky on the globe: stars from the Yale Bright Star Catalogue (Hoffleit &amp;
            Warren, NASA Astronomical Data Center); Milky Way from{' '}
            <ExternalLink href="https://svs.gsfc.nasa.gov/4851">Deep Star Maps 2020</ExternalLink>,
            NASA/Goddard Space Flight Center Scientific Visualization Studio, Gaia DR2:
            ESA/Gaia/DPAC.
          </li>
          <li data-testid="about-model">
            3D sleigh team on the globe:
            <ul>
              {ASSET_CREDITS.map((credit) => (
                <li key={credit.title}>
                  {credit.sourceUrl ? (
                    <ExternalLink href={credit.sourceUrl}>{credit.title}</ExternalLink>
                  ) : (
                    credit.title
                  )}{' '}
                  by {credit.author} ({credit.licence}).{credit.changes && ` ${credit.changes}`}
                </li>
              ))}
            </ul>
          </li>
          <li data-testid="about-gifts">
            Gifts: one for each of the {formatGifts(route.worldPopulation.count)} people on Earth (
            {route.worldPopulation.source}). Coastlines for gifts dropped over land:{' '}
            <ExternalLink href="https://www.naturalearthdata.com/">Natural Earth</ExternalLink>{' '}
            (public domain).
          </li>
          <li data-testid="about-places">
            Place names (continents, countries, seas, natural regions, lakes and rivers): Natural
            Earth too (public domain). Landmark facts are written for this project.
          </li>
          <PhotoCredits />
          <li data-testid="about-music">
            Music, with thanks to the composers. {MUSIC_CHANGES}
            <ul>
              {MUSIC_TRACKS.map((track) => (
                <li key={track.file}>
                  <ExternalLink href={track.sourceUrl}>{track.title}</ExternalLink> by{' '}
                  {track.author} (
                  <ExternalLink href={MUSIC_LICENCE_URLS[track.licence]}>
                    {track.licence}
                  </ExternalLink>
                  ).
                </li>
              ))}
            </ul>
          </li>
          <li data-testid="about-bells">
            Jingle bells:{' '}
            <ExternalLink href={BELL_CREDIT.sourceUrl}>{BELL_CREDIT.title}</ExternalLink> by{' '}
            {BELL_CREDIT.author} ({BELL_CREDIT.licence}). {BELL_CREDIT.changes}
          </li>
          <li data-testid="about-little-bell">
            Ježíšek&apos;s bell:{' '}
            <ExternalLink href={LITTLE_BELL_CREDIT.sourceUrl}>
              {LITTLE_BELL_CREDIT.title}
            </ExternalLink>{' '}
            by {LITTLE_BELL_CREDIT.author} ({LITTLE_BELL_CREDIT.licence}).{' '}
            {LITTLE_BELL_CREDIT.changes}
          </li>
          <li data-testid="about-font">
            Festive lettering:{' '}
            <ExternalLink href="https://fonts.google.com/specimen/Mountains+of+Christmas">
              Mountains of Christmas
            </ExternalLink>{' '}
            by Tart Workshop (Apache License 2.0), bundled with the app.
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
