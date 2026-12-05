// Interface stub for TDD (T020); implemented in T021.
import type { Route } from '../route/schema.ts';
import type { LngLat } from '../geo/geo.ts';
import type { JourneyState } from './state.ts';

export function travelledPath(_route: Route, _year: number, _nowUtc: number): LngLat[] {
  throw new Error('travelledPath: not implemented');
}

export function remainingStopIndices(_state: JourneyState, _route: Route): number[] {
  throw new Error('remainingStopIndices: not implemented');
}
