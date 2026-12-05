// Notice texts used across the app (store, map, panels).
import type { Notice } from './store.ts';

export const TIME_NOTICE: Notice = {
  id: 'time',
  message: "Couldn't check the time with the server, so Santa's position uses your device clock.",
};

export const MAP_NOTICE: Notice = {
  id: 'map',
  message: "Some map details couldn't be loaded. Santa's journey is still shown.",
};

export const PREVIEW_ENDED_NOTICE: Notice = {
  id: 'preview-ended',
  message: 'Santa has set off for real! The preview has ended so you can follow him live.',
};

export const GLOBE_NOTICE: Notice = {
  id: 'globe-unsupported',
  message: "Your device can't show the 3D globe, so the 2D map is shown instead.",
};
