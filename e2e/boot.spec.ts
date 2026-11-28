import { expect, test } from '@playwright/test';

test('production build boots without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });

  await page.goto('/jungle-cruise-runner/');
  await expect(page.locator('#game-container canvas')).toBeVisible();

  expect(errors).toEqual([]);
});
