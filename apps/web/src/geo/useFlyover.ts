// The "Flying over" readout (specs/020 FR-001 to FR-005, research R9).
import { useMemo } from 'react';
import { flyoverText, type JourneyState } from '@santa/core';
import { useAppStore, type PlacesState } from '../app/store.ts';

/** Position steps per degree the text is memoised on (0.01°, about 1 km, finer than the outlines). */
const KEY_STEPS = 100;

/**
 * What lies below the gift-bringer, or null while he is on the ground (delivering, standing at a
 * pit stop, before departure, after return) or while the place data is missing.
 */
export function flyoverFor(snapshot: JourneyState | null, places: PlacesState): string | null {
  if (snapshot?.phase !== 'in-flight' || snapshot.flight.altitudeM <= 0) return null;
  if (places === 'loading' || places === 'failed') return null;
  return flyoverText(places.index, snapshot.position) || null;
}

const key = (degrees: number) => Math.round(degrees * KEY_STEPS);

export function useFlyover(): string | null {
  const snapshot = useAppStore((s) => s.snapshot);
  const places = useAppStore((s) => s.places);
  const flying = snapshot?.phase === 'in-flight' && snapshot.flight.altitudeM > 0;
  const lonKey = snapshot ? key(snapshot.position.lon) : 0;
  const latKey = snapshot ? key(snapshot.position.lat) : 0;
  return useMemo(() => {
    if (!flying || places === 'loading' || places === 'failed') return null;
    // Divide (not multiply by 0.01): 18000 / 100 is exactly 180, so no flip across the date line.
    return flyoverText(places.index, { lon: lonKey / KEY_STEPS, lat: latKey / KEY_STEPS }) || null;
  }, [flying, lonKey, latKey, places]);
}
