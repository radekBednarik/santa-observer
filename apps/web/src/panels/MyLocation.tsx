// "My location" (FR-026 to FR-030): pick a city or use the browser location (nearest stop), then
// see when Santa arrives there. Only the chosen stop id is stored; coordinates never leave the
// device and the "N km from you" note lives in component state only.
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { areaStatus, searchStops, seasonYear, type Route } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { browserGeolocation, createGeolocation, type AreaResult } from '../services/geolocation.ts';
import { About } from './About.tsx';
import { GuideButton } from '../guide/Guide.tsx';
import { formatLocalTime } from './format.ts';
import { useBringer } from '../bringer/useBringer.ts';

const MESSAGES: Record<Exclude<AreaResult, { ok: true }>['reason'], string> = {
  denied: 'Location access was not allowed. You can search for your city instead.',
  timeout: "Your location couldn't be found in time. You can search for your city instead.",
  unavailable: "Your location isn't available right now. You can search for your city instead.",
  unsupported: "This browser can't share your location. You can search for your city instead.",
};

const km = (value: number) =>
  `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)} km`;

export function MyLocation() {
  const bringer = useBringer();
  const route = useAppStore((s) => s.route);
  const areaIndex = useAppStore((s) => s.areaStopIndex);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  const open = useAppStore((s) => s.locationPanelOpen);
  // Announce only areas chosen in this session, not a saved one on every page load.
  const [announce, setAnnounce] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  if (!route) return null;

  const area = areaIndex === null ? null : route.stops[areaIndex];
  const status =
    areaIndex !== null && nowUtc !== null && snapshot
      ? areaStatus(route, seasonYear(nowUtc), nowUtc, areaIndex)
      : null;

  return (
    <div className="my-location">
      <div className="pill-row">
        <button
          ref={toggleRef}
          type="button"
          className="pill-button"
          aria-expanded={open}
          data-testid="my-location-open"
          onClick={() => {
            // Opening closes stop details (one card at a time, in the store).
            useAppStore.getState().setLocationPanelOpen(!open);
          }}
        >
          My location
        </button>
        <About />
        <GuideButton />
      </div>
      {/* Mounted only while open, so every opening starts without an old query, note or message. */}
      {open && (
        <LocationPanel
          route={route}
          area={area ?? null}
          status={status}
          toggleRef={toggleRef}
          onChosen={() => {
            setAnnounce(true);
          }}
        />
      )}
      {/* Announce the chosen area once (not the live distance, which changes every second). */}
      <p className="sr-only" role="status">
        {announce && area && status
          ? `${area.name}: ${bringer.name} ${status.status === 'upcoming' ? 'arrives' : 'visited'} ${formatLocalTime(status.arrivalUtc)}`
          : ''}
      </p>
    </div>
  );
}

function LocationPanel({
  route,
  area,
  status,
  toggleRef,
  onChosen,
}: {
  route: Route;
  area: Route['stops'][number] | null;
  status: ReturnType<typeof areaStatus> | null;
  toggleRef: RefObject<HTMLButtonElement | null>;
  onChosen: () => void;
}) {
  const bringer = useBringer();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState<string | null>(null);
  const [nearest, setNearest] = useState<{ index: number; distanceKm: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchStops(route, query), [route, query]);
  const optionId = (i: number) => `${listId}-option-${String(i)}`;

  // Keep the highlighted option visible in the scrolling list.
  useEffect(() => {
    if (active < 0) return;
    const option = document.getElementById(`${listId}-option-${String(active)}`);
    if (option && 'scrollIntoView' in option) option.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);

  const close = () => {
    useAppStore.getState().setLocationPanelOpen(false);
    toggleRef.current?.focus();
  };

  const choose = (index: number, fromSearch: boolean) => {
    useAppStore.getState().setArea(index);
    onChosen();
    setQuery('');
    setActive(-1);
    setMessage(null);
    if (fromSearch) {
      setNearest(null);
      inputRef.current?.focus();
    }
  };

  const locateMe = async () => {
    setLocating(true);
    setMessage(null);
    const result = await createGeolocation({
      route,
      geolocation: browserGeolocation(),
    }).requestArea();
    setLocating(false);
    if (result.ok) {
      choose(result.stopIndex, false);
      setNearest({ index: result.stopIndex, distanceKm: result.distanceKm });
    } else {
      setNearest(null);
      setMessage(MESSAGES[result.reason]);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (event.key === 'Enter') {
      const index = results[active] ?? (results.length === 1 ? results[0] : undefined);
      if (index !== undefined) {
        event.preventDefault();
        choose(index, true);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (query !== '') {
        setQuery('');
        setActive(-1);
      } else {
        close();
      }
    }
  };

  return (
    <section className="my-location-panel" data-testid="my-location" aria-label="My location">
      <label htmlFor={`${listId}-input`}>Find your city</label>
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        placeholder="e.g. Prague"
        value={query}
        data-testid="area-search"
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />
      {results.length > 0 && (
        <ul id={listId} role="listbox" className="area-options" aria-label="Matching cities">
          {results.map((index, i) => {
            const stop = route.stops[index];
            if (!stop) return null;
            return (
              <li
                key={stop.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                className={i === active ? 'active' : undefined}
                onMouseDown={(event) => {
                  event.preventDefault(); // keep focus in the input
                }}
                onClick={() => {
                  choose(index, true);
                }}
              >
                {stop.name}, {stop.country}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className="link-button"
        disabled={locating}
        data-testid="area-geolocate"
        onClick={() => {
          void locateMe();
        }}
      >
        {locating ? 'Finding you…' : 'Use my location'}
      </button>
      {message && (
        <p className="area-message" role="status" data-testid="area-message">
          {message}
        </p>
      )}
      {nearest && route.stops[nearest.index] && (
        <p className="hint" data-testid="area-nearest">
          Nearest stop: {route.stops[nearest.index]?.name}, {km(nearest.distanceKm)} from you
        </p>
      )}
      {area && status && (
        <div className="area-status" data-testid="area-status">
          <h3>
            {area.name}, {area.country}
          </h3>
          {status.status === 'upcoming' ? (
            <>
              <p data-testid="area-eta">
                {bringer.name} arrives {formatLocalTime(status.arrivalUtc)}
              </p>
              <p data-testid="area-distance">He is {km(status.distanceKm)} away</p>
            </>
          ) : (
            <p data-testid="area-eta">
              {bringer.name} visited {formatLocalTime(status.arrivalUtc)}
            </p>
          )}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              useAppStore.getState().setArea(null);
              setNearest(null);
            }}
          >
            Clear
          </button>
        </div>
      )}
    </section>
  );
}
