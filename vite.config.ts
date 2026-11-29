import { defineConfig } from 'vite';
import { artPlugin } from './scripts/art-plugin.ts';

export default defineConfig({
  base: '/jungle-cruise-runner/',
  plugins: [artPlugin()],
  build: {
    // Phaser alone is ~1.4 MB minified; its gzipped payload is accepted in ADR 0001.
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 8080,
  },
});
