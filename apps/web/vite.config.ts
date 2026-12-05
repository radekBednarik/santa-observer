import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        // The route is fetched at runtime; give it a stable, cacheable path (contracts/http-api.md).
        assetFileNames: (asset) =>
          asset.names.includes('route.json')
            ? 'data/route.[hash].json'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
