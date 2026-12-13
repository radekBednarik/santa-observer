// Santa's flat marker as a map-aligned DOM element (specs/019 US3, research R6). It replaces a
// symbol layer whose GeoJSON source was re-sent to the map's workers on every frame, which made
// them rebuild its tiles and copy its icons back each time. A MapLibre Marker moves with a CSS
// transform instead; it looks the same: same picture, size by zoom, heading aligned to the map,
// night dimming, hidden behind the globe, and it never catches clicks meant for the map.
import type { Bringer } from '@santa/core';
import type { santaFeature } from './layers.ts';
import { MARKER_FLOOR } from './layers.ts';

/** The pictures are 64 px drawn at pixel ratio 2, as the map icons were. */
export const SANTA_MARKER_PX = 32;
/** The old `icon-size`: 0.8 at zoom 1 to 1.2 at zoom 6, linear, clamped outside. */
const SIZE_STOPS = { fromZoom: 1, from: 0.8, toZoom: 6, to: 1.2 } as const;

export function santaMarkerSize(zoom: number): number {
  const { fromZoom, from, toZoom, to } = SIZE_STOPS;
  const t = Math.min(1, Math.max(0, (zoom - fromZoom) / (toZoom - fromZoom)));
  return SANTA_MARKER_PX * (from + (to - from) * t);
}

/** Night dimming of the old icon (specs/015 FR-014): the floor at full night, 1 by day. */
export function santaMarkerOpacity(daylight: number): number {
  return MARKER_FLOOR + (1 - MARKER_FLOOR) * daylight;
}

export function santaMarkerPicture(bringer: Bringer, baseUrl: string): string {
  return `${baseUrl}icons/${bringer === 'jezisek' ? 'jezisek' : 'sleigh'}.svg`;
}

/** The options the wrapper gives MapLibre's Marker (a subset of its MarkerOptions). */
export interface SantaMarkerOptions {
  element: HTMLElement;
  rotationAlignment: 'map';
  pitchAlignment: 'map';
  opacityWhenCovered: string;
  subpixelPositioning: boolean;
}

/** What the wrapper needs of a MapLibre Marker. */
interface MarkerLike {
  setLngLat(lngLat: [number, number]): unknown;
  setRotation(rotation: number): unknown;
  setOpacity(opacity?: string, opacityWhenCovered?: string): unknown;
  addTo(map: never): unknown;
  remove(): unknown;
}

export interface SantaMarkerMap {
  getZoom(): number;
  on(type: 'zoom', listener: () => void): unknown;
  off(type: 'zoom', listener: () => void): unknown;
}

export interface SantaMarker {
  /** Move, turn and dim the marker to a `santaFeature` (position already clamped for 2D). */
  update(feature: ReturnType<typeof santaFeature>): void;
  setBringer(bringer: Bringer): void;
  /** Shown or hidden by the one-Santa rule (hidden while the 3D figure is shown). */
  setVisible(visible: boolean): void;
  remove(): void;
}

export function createSantaMarker(options: {
  Marker: new (options: SantaMarkerOptions) => MarkerLike;
  map: SantaMarkerMap;
  bringer: Bringer;
  baseUrl: string;
}): SantaMarker {
  const { map, baseUrl } = options;
  const element = document.createElement('div');
  element.className = 'santa-marker';
  element.setAttribute('aria-hidden', 'true');
  element.style.pointerEvents = 'none';
  // Both gift-bringers' pictures, loaded up front (as the map icons were): a switch shows the
  // other one at once instead of an empty marker while it loads.
  const images = new Map<Bringer, HTMLImageElement>();
  for (const bringer of ['santa', 'jezisek'] as const) {
    const image = document.createElement('img');
    image.alt = '';
    image.draggable = false;
    image.src = santaMarkerPicture(bringer, baseUrl);
    images.set(bringer, image);
    element.append(image);
  }
  const showBringer = (bringer: Bringer) => {
    for (const [owner, image] of images) image.style.display = owner === bringer ? 'block' : 'none';
  };
  showBringer(options.bringer);

  const resize = () => {
    const px = `${String(santaMarkerSize(map.getZoom()))}px`;
    for (const image of images.values()) {
      image.style.width = px;
      image.style.height = px;
    }
  };
  resize();
  map.on('zoom', resize);

  const marker = new options.Marker({
    element,
    rotationAlignment: 'map',
    pitchAlignment: 'map',
    // Behind the planet on the globe the old icon was not drawn either.
    opacityWhenCovered: '0',
    // Smooth movement: the marker moves a little every frame.
    subpixelPositioning: true,
  });
  let added = false;
  let shownOpacity = '';
  let shownHeading: number | undefined;

  return {
    update(feature) {
      const [lon = 0, lat = 0] = feature.geometry.coordinates;
      // Each call re-places the element: turn it only when the heading changed.
      const heading = feature.properties.heading;
      if (heading !== shownHeading) {
        marker.setRotation(heading);
        shownHeading = heading;
      }
      marker.setLngLat([lon, lat]);
      const opacity = String(santaMarkerOpacity(feature.properties.daylight));
      if (opacity !== shownOpacity) {
        marker.setOpacity(opacity, '0');
        shownOpacity = opacity;
      }
      if (!added) {
        marker.addTo(map as never);
        added = true;
      }
    },
    setBringer(bringer) {
      showBringer(bringer);
    },
    setVisible(visible) {
      element.style.display = visible ? '' : 'none';
    },
    remove() {
      map.off('zoom', resize);
      marker.remove();
    },
  };
}
