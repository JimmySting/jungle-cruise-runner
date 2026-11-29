import { expect, test } from '@playwright/test';

test('production build boots without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  // A broken art plugin ships no art (ADR 0003), so both atlas files must load.
  const atlasImage = page.waitForResponse((r) => r.url().endsWith('/atlas.png'));
  const atlasJson = page.waitForResponse((r) => r.url().endsWith('/atlas.json'));

  await page.goto('./');
  await expect(page.locator('#game-container canvas')).toBeVisible();

  // Check the type too: `vite preview` answers a missing file with index.html and a 200.
  for (const [response, type] of [
    [await atlasImage, 'image/png'],
    [await atlasJson, 'application/json'],
  ] as const) {
    expect(response.status(), response.url()).toBe(200);
    expect(response.headers()['content-type'], response.url()).toContain(type);
  }
  expect(errors).toEqual([]);
});
