import { vi } from 'vitest';

// Serve the app from a non-root base in unit tests, so a request that ignores BASE_PATH fails
// (specs/002-subpath-deployment). Vitest leaves BASE_URL at "/" whatever the config's `base`.
vi.stubEnv('BASE_URL', '/test-base/');
