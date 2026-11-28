/// <reference types="node" />

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

// Smoke-tests the production build in dist/, served at the Pages base path.
// Run `pnpm build` first; this config never builds.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/jungle-cruise-runner/`,
    reuseExistingServer: !process.env.CI,
  },
});
