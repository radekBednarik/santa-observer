import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'basePath.test.ts'],
    passWithNoTests: true,
    // A non-root base, so unit tests catch requests that ignore BASE_PATH (specs/002).
    setupFiles: ['./vitest.setup.ts'],
  },
});
