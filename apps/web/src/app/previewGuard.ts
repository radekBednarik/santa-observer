// FR-025: what a running preview must do on each frame, given the trusted (live) time.
import { departureUtc, returnUtc, seasonYear, type PreviewStatus, type Route } from '@santa/core';

export type PreviewAction = 'live-departure' | 'exit' | null;

export function previewAction(input: {
  mode: 'live' | 'preview';
  previewStatus: PreviewStatus | null;
  route: Route;
  liveNowUtc: number;
}): PreviewAction {
  const { mode, previewStatus, route, liveNowUtc } = input;
  if (mode !== 'preview' || previewStatus === null) return null;
  // The real journey takes precedence over a preview.
  const year = seasonYear(liveNowUtc);
  if (liveNowUtc >= departureUtc(route, year) && liveNowUtc < returnUtc(route, year)) {
    return 'live-departure';
  }
  return previewStatus === 'ended' ? 'exit' : null;
}
