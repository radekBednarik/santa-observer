// The two gift-bringers (specs/012). Ježíšek, the Czech Christ Child, flies Santa's route on
// Christmas Eve evening: the same stops, every time 6 hours earlier, starting from and returning
// to Bethlehem. He is a derived route, so every route-based function (journey state, path, times,
// preview bounds, My location) follows him without a second journey engine (research R1).
import type { GeoPoint, Route } from '../route/schema.ts';

export type Bringer = 'santa' | 'jezisek';

export const BRINGERS: readonly Bringer[] = Object.freeze(['santa', 'jezisek'] as const);

/** Ježíšek's home: Bethlehem, the birthplace of Jesus. */
export const BETHLEHEM: Readonly<GeoPoint> = Object.freeze({ lat: 31.7054, lon: 35.2024 });

/** Santa reaches stops around local midnight; Ježíšek around 18:00 on 24 December. */
export const JEZISEK_SHIFT_MINUTES = 360;

const derived = new WeakMap<Route, Route>();

/**
 * The route the chosen gift-bringer flies. Santa's is the route itself. Ježíšek's is memoised per
 * route (a stable object, so per-route caches keep working) and frozen like parsed routes. Route
 * data holds land spans only for Santa's North Pole legs, so his legs from and back to Bethlehem
 * drop no gifts in flight (spec clarification); the total stays exact.
 */
export function bringerRoute(route: Route, bringer: Bringer): Route {
  if (bringer === 'santa') return route;
  let jezisek = derived.get(route);
  if (!jezisek) {
    const spans = route.landSpans;
    jezisek = Object.freeze({
      ...route,
      home: BETHLEHEM,
      scheduleShiftMinutes: JEZISEK_SHIFT_MINUTES,
      landSpans: Object.freeze([
        Object.freeze([]),
        ...spans.slice(1, -1),
        Object.freeze([]),
      ]) as unknown as Route['landSpans'],
    });
    derived.set(route, jezisek);
  }
  return jezisek;
}
