// The "Encounters" fact and its log (specs/024 FR-010 to FR-012, research R8): the count so far
// and a mystery countdown to the next one, as a button that opens the list of past encounters.
import { useRef } from 'react';
import { encounterTimes, type Bringer, type EncounterState, type Route } from '@santa/core';
import { formatCountdown, formatLocalTime } from '../panels/format.ts';
import { ENCOUNTER_TITLES, encounterCaption } from './encounterText.ts';

export interface EncounterLogItem {
  index: number;
  title: string;
  caption: string;
  place: string;
  startUtc: number;
}

/** The encounters started so far, newest first (FR-012). */
export function encounterLog(
  route: Route,
  year: number,
  state: EncounterState,
  bringer: Bringer,
): EncounterLogItem[] {
  const times = encounterTimes(route, year);
  const items: EncounterLogItem[] = [];
  for (let i = Math.min(state.count, times.length) - 1; i >= 0; i--) {
    const e = route.encounters?.[i];
    const t = times[i];
    if (!e || !t) continue;
    items.push({
      index: i,
      title: ENCOUNTER_TITLES[e.kind],
      caption: encounterCaption(e.kind, e.caption, bringer),
      place: e.place,
      startUtc: t.startUtc,
    });
  }
  return items;
}

export function EncountersFact({
  route,
  year,
  state,
  bringer,
  nowUtc,
  label = 'Encounters',
  testIdPrefix = 'info',
}: {
  route: Route;
  year: number;
  state: EncounterState;
  bringer: Bringer;
  nowUtc: number;
  label?: string;
  testIdPrefix?: 'info' | 'summary';
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const log = encounterLog(route, year, state, bringer);
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <button
          type="button"
          className="link-button"
          data-testid={`${testIdPrefix}-encounters`}
          aria-label={`${String(state.count)} encounters so far: show the list`}
          onClick={() => {
            dialog.current?.showModal();
            heading.current?.focus();
          }}
        >
          {state.count}
          {state.nextStartUtc !== null && (
            <>
              {' · next in '}
              <span data-testid={`${testIdPrefix}-next-encounter-countdown`}>
                {formatCountdown(state.nextStartUtc - nowUtc)}
              </span>
            </>
          )}
        </button>
        <dialog
          ref={dialog}
          className="about-dialog encounters-dialog"
          data-testid="encounters-dialog"
          aria-labelledby="encounters-title"
        >
          <h2 id="encounters-title" ref={heading} tabIndex={-1}>
            Encounters
          </h2>
          {log.length === 0 ? (
            <p>Nothing odd yet. Keep watching the skies!</p>
          ) : (
            <ol className="encounter-log">
              {log.map((item) => (
                <li key={item.index} data-testid="encounter-log-item">
                  <strong>{item.title}</strong>
                  <span className="encounter-log-when">
                    {formatLocalTime(item.startUtc)} · {item.place}
                  </span>
                  <span>{item.caption}</span>
                </li>
              ))}
            </ol>
          )}
          <form method="dialog">
            <button type="submit" className="pill-button">
              Close
            </button>
          </form>
        </dialog>
      </dd>
    </div>
  );
}
