// The home frame (specs/014 research R1, R9): the gift-bringer's home point and the heading of his
// flight pose at departure. The home is laid out in the team's model space at this point and
// heading, so the end of the roll-out is exactly the team's first flight frame.
import { getJourneyState, seasonYear, type Bringer, type Route } from '@santa/core';
import type { HomePhaseKind } from './homePhase.ts';

export interface HomeFrame {
  lng: number;
  lat: number;
  headingDeg: number;
}

export function homeFrame(route: Route, departureUtc: number): HomeFrame {
  const start = getJourneyState(route, seasonYear(departureUtc), departureUtc - 1);
  return { lng: start.position.lon, lat: start.position.lat, headingDeg: start.headingDeg };
}

/** The home drawn this frame (specs/014 contracts/home-ui.md). */
export interface HomeFrameInfo {
  shown: boolean;
  bringer: Bringer;
  kind: HomePhaseKind;
  progress: number;
  /** The team's pose in the home frame; the identity is the flight pose. */
  carrier: { x: number; y: number; z: number; yawRad: number };
  /**
   * While the team is at home: where the follow camera looks ([lng, lat], just behind the team
   * so the raised island sits mid-screen) and the bearing that shows the home from the front.
   */
  view?: { key: string; center: [number, number]; bearing: number };
}
