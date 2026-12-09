// The globe camera's limits (specs/014 research R11). MapLibre's own globe constrain lets the
// centre reach a pole only while zoomed far out, so Santa's home at the North Pole could not be
// looked at closely. This keeps MapLibre's zoom limits (raised near the poles for the planet's
// scale, as its default does) but lets the centre reach the pole; past the mercator edge the zoom
// stops at POLE_FREE_MAX_ZOOM, before MapLibre starts drawing the globe flat.
const MAX_MERCATOR_LAT = 85.051129;
const RAD = Math.PI / 180;

/** Highest zoom while the centre is past the mercator edge (near a pole). */
export const POLE_FREE_MAX_ZOOM = 10;

export function poleConstrain(
  lng: number,
  lat: number,
  zoom: number,
  minZoom: number,
  maxZoom: number,
): { lng: number; lat: number; zoom: number } {
  const planetLat = Math.min(Math.abs(lat), MAX_MERCATOR_LAT);
  const lowest = minZoom + Math.log2(1 / Math.cos(planetLat * RAD));
  // Past the mercator edge the globe must stay a globe: the zoom stops at POLE_FREE_MAX_ZOOM.
  const highest =
    Math.abs(lat) > MAX_MERCATOR_LAT ? Math.min(maxZoom, POLE_FREE_MAX_ZOOM) : maxZoom;
  return { lng, lat, zoom: Math.min(highest, Math.max(lowest, zoom)) };
}
