import { defineConfig, devices } from '@playwright/test';

// SMOKE_PORT lets parallel worktrees each serve their own dist/.
const PORT = Number(process.env.SMOKE_PORT) || 4173;
// Must match `base` in vite.config.ts.
const BASE_PATH = '/jungle-cruise-runner/';

// Smoke-tests the production build in dist/, served at the Pages base path.
// Run `pnpm build` first; this config never builds.
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]]
    : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    cwd: '..',
    url: `http://localhost:${PORT}${BASE_PATH}`,
    // Never reuse: a server already on the port may be serving another checkout's dist/.
    reuseExistingServer: false,
  },
});
