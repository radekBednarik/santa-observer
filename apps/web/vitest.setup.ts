import { vi } from 'vitest';

// Serve the app from a non-root base in unit tests, so a request that ignores BASE_PATH fails
// (specs/002-subpath-deployment). Vitest leaves BASE_URL at "/" whatever the config's `base`.
vi.stubEnv('BASE_URL', '/test-base/');

// jsdom has no modal dialogs (specs/013 guide, About): open and close like a browser does, firing
// `close` so the app's close handling runs.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};
