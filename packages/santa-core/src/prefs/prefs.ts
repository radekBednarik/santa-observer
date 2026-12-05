// Interface stub for TDD (T048); implemented in T051.
import type { Route } from '../route/schema.ts';

export type View = '2d' | '3d';

export interface ViewPreferences {
  view: View;
  follow: boolean;
  /** A route stop id, never coordinates (FR-030). */
  areaStopId?: string;
}

export const DEFAULT_PREFERENCES: ViewPreferences = { view: '2d', follow: true };

export function parsePreferences(_raw: string | null, _route: Route): ViewPreferences {
  throw new Error('parsePreferences: not implemented');
}

export function serializePreferences(_prefs: ViewPreferences): string {
  throw new Error('serializePreferences: not implemented');
}
