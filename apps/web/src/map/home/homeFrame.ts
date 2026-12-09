// The home frame (specs/014 research R1, R9): the gift-bringer's home point and the heading of his
// flight pose at departure. The home is laid out in the team's model space at this point and
// heading, so the end of the roll-out is exactly the team's first flight frame.
import { getJourneyState, seasonYear, type Route } from '@santa/core';

export interface HomeFrame {
  lng: number;
  lat: number;
  headingDeg: number;
}

export function homeFrame(route: Route, departureUtc: number): HomeFrame {
  const start = getJourneyState(route, seasonYear(departureUtc), departureUtc - 1);
  return { lng: start.position.lon, lat: start.position.lat, headingDeg: start.headingDeg };
}
