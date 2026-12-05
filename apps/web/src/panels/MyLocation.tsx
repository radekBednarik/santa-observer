// "My location" (FR-026 to FR-030): pick a city or use the browser location (nearest stop), then
// see when Santa arrives there. Only the chosen stop id is stored; coordinates never leave the
// device and the "N km from you" note lives in component state only.
import { useId, useMemo, useState } from 'react';
import { areaStatus, searchStops, seasonYear } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { browserGeolocation, createGeolocation, type AreaResult } from '../services/geolocation.ts';
import { About } from './About.tsx';
import { formatLocalTime } from './format.ts';

const MESSAGES: Record<Exclude<AreaResult, { ok: true }>['reason'], string> = {
  denied: 'Location access was not allowed. You can search for your city instead.',
  timeout: "Your location couldn't be found in time. You can search for your city instead.",
  unavailable: "Your location isn't available right now. You can search for your city instead.",
  unsupported: "This browser can't share your location. You can search for your city instead.",
};

const km = (value: number) =>
  `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)} km`;

export function MyLocation() {
  const route = useAppStore((s) => s.route);
  const areaIndex = useAppStore((s) => s.areaStopIndex);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [nearest, setNearest] = useState<{ index: number; distanceKm: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const listId = useId();

  const results = useMemo(() => (route ? searchStops(route, query) : []), [route, query]);
  if (!route) return null;

  const choose = (index: number) => {
    useAppStore.getState().setArea(index);
    setQuery('');
    setMessage(null);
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
      setNearest({ index: result.stopIndex, distanceKm: result.distanceKm });
      choose(result.stopIndex);
    } else {
      setNearest(null);
      setMessage(MESSAGES[result.reason]);
    }
  };

  const area = areaIndex === null ? null : route.stops[areaIndex];
  const status =
    areaIndex !== null && nowUtc !== null && snapshot
      ? areaStatus(route, seasonYear(nowUtc), nowUtc, areaIndex)
      : null;

  return (
    <div className="my-location">
      <div className="pill-row">
        <button
          type="button"
          className="pill-button"
          aria-expanded={open}
          data-testid="my-location-open"
          onClick={() => {
            // One card at a time on small screens: opening My location closes stop details.
            if (!open) useAppStore.getState().selectStop(null);
            setOpen(!open);
          }}
        >
          My location
        </button>
        <About />
      </div>
      {open && (
        <section className="my-location-panel" data-testid="my-location" aria-label="My location">
          <label htmlFor={`${listId}-input`}>Find your city</label>
          <input
            id={`${listId}-input`}
            type="search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder="e.g. Prague"
            value={query}
            data-testid="area-search"
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
          {results.length > 0 && (
            <ul id={listId} role="listbox" className="area-options">
              {results.map((index) => {
                const stop = route.stops[index];
                if (!stop) return null;
                return (
                  <li
                    key={stop.id}
                    role="option"
                    aria-selected={index === areaIndex}
                    tabIndex={0}
                    onClick={() => {
                      choose(index);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        choose(index);
                      }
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
            <div className="area-status">
              <h3>
                {area.name}, {area.country}
              </h3>
              {status.status === 'upcoming' ? (
                <>
                  <p data-testid="area-eta">Santa arrives {formatLocalTime(status.arrivalUtc)}</p>
                  <p data-testid="area-distance">He is {km(status.distanceKm)} away</p>
                </>
              ) : (
                <p data-testid="area-eta">Santa visited {formatLocalTime(status.arrivalUtc)}</p>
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
      )}
    </div>
  );
}
