// Web Mercator screen projection for e2e taps: with Follow Santa on, the map is centred on
// Santa at a known zoom, so stop positions on screen can be computed without the map instance.
const TILE = 512;

function world(lon: number, lat: number, zoom: number) {
  const size = TILE * 2 ** zoom;
  const phi = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2) * size,
  };
}

export function screenPoint(
  target: { lon: number; lat: number },
  center: { lon: number; lat: number },
  zoom: number,
  viewport: { width: number; height: number },
) {
  const t = world(target.lon, target.lat, zoom);
  const c = world(center.lon, center.lat, zoom);
  return { x: viewport.width / 2 + (t.x - c.x), y: viewport.height / 2 + (t.y - c.y) };
}
