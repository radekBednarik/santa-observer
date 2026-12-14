// The "Flying over" readout (specs/020 FR-001 to FR-005, research R9).
import { useMemo } from 'react';
import { flyoverText, type JourneyState } from '@santa/core';
import { useAppStore, type PlacesState } from '../app/store.ts';

/** Rounding of the position the text is memoised on (about 1 km, finer than the outlines). */
const KEY_DEGREES = 0.01;

/**
 * What lies below the gift-bringer, or null while he is on the ground (delivering, standing at a
 * pit stop, before departure, after return) or while the place data is missing.
 */
export function flyoverFor(snapshot: JourneyState | null, places: PlacesState): string | null {
  if (snapshot?.phase !== 'in-flight' || snapshot.flight.altitudeM <= 0) return null;
  if (places === 'loading' || places === 'failed') return null;
  return flyoverText(places.index, snapshot.position);
}

const key = (degrees: number) => Math.round(degrees / KEY_DEGREES);

export function useFlyover(): string | null {
  const snapshot = useAppStore((s) => s.snapshot);
  const places = useAppStore((s) => s.places);
  const flying = snapshot?.phase === 'in-flight' && snapshot.flight.altitudeM > 0;
  const lonKey = snapshot ? key(snapshot.position.lon) : 0;
  const latKey = snapshot ? key(snapshot.position.lat) : 0;
  return useMemo(() => {
    if (!flying || places === 'loading' || places === 'failed') return null;
    return flyoverText(places.index, { lon: lonKey * KEY_DEGREES, lat: latKey * KEY_DEGREES });
  }, [flying, lonKey, latKey, places]);
}
