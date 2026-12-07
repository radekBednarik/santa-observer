// Notice texts used across the app (store, map, panels). `{name}` and `{possessive}` are filled
// with the chosen gift-bringer when shown (specs/012 FR-018).
import type { Notice } from './store.ts';

export const TIME_NOTICE: Notice = {
  id: 'time',
  message:
    "Couldn't check the time with the server, so {possessive} position uses your device clock.",
};

export const MAP_NOTICE: Notice = {
  id: 'map',
  message: "Some map details couldn't be loaded. {possessive} journey is still shown.",
};

/** Satellite imagery could not be loaded (specs/004 FR-012): shown at most once per visit. */
export const IMAGERY_NOTICE: Notice = {
  id: 'imagery',
  message:
    "Satellite imagery couldn't be loaded. {possessive} journey is still shown; switch to the night map for a clearer view.",
};

export const PREVIEW_ENDED_NOTICE: Notice = {
  id: 'preview-ended',
  message: '{name} has set off for real! The preview has ended so you can follow him live.',
};

export const GLOBE_NOTICE: Notice = {
  id: 'globe-unsupported',
  message: "Your device can't show the 3D globe, so the 2D map is shown instead.",
};
