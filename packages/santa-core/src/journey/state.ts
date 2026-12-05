// Interface stub for TDD (T018); implemented in T019.
import type { GeoPoint, Route } from '../route/schema.ts';

export type JourneyPhase = 'pre-departure' | 'in-flight' | 'at-stop' | 'returned';

export interface JourneyState {
  phase: JourneyPhase;
  position: GeoPoint;
  headingDeg: number;
  lastStopIndex: number;
  nextStopIndex: number | null;
  nextArrivalUtc: number | null;
  stopsVisited: number;
  giftsDelivered: number;
  departureUtc: number;
  returnUtc: number;
}

export function getJourneyState(_route: Route, _year: number, _nowUtc: number): JourneyState {
  throw new Error('getJourneyState: not implemented');
}
