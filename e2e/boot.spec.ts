import { expect, type Page, test } from '@playwright/test';
import type { Game } from 'phaser';

// Set by src/main.ts so this test can read Phaser's texture manager.
declare global {
  interface Window {
    game?: Game;
  }
}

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

  // The atlas can load yet lack the launch (a renamed or dropped grid), so ask
  // Phaser's texture manager for the launch's frame once the atlas is in it.
  const hasLaunch = await page.waitForFunction(() => {
    const textures = window.game?.textures;
    return textures?.exists('atlas')
      ? { launch: textures.get('atlas').has('launch/0') }
      : undefined;
  });
  expect(await hasLaunch.jsonValue()).toEqual({ launch: true });
  expect(errors).toEqual([]);
});

test('distance on the game container grows within 2 s of load', async ({ page }) => {
  await page.goto('./');
  // The scene mirrors whole-metre distance into data-distance (src/game/scenes/Run.ts),
  // starting at 0, so one 2 s deadline from load covers both appearing and growing.
  const container = page.locator('#game-container');
  await expect
    .poll(async () => Number((await container.getAttribute('data-distance')) ?? NaN), {
      timeout: 2000,
    })
    .toBeGreaterThan(0);
});

test('production build has no tuning panel', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#game-container canvas')).toBeVisible();
  // The panel mounts after the game starts (src/main.ts), so wait for the run to be going first.
  const container = page.locator('#game-container');
  await expect
    .poll(async () => Number((await container.getAttribute('data-distance')) ?? NaN), {
      timeout: 2000,
    })
    .toBeGreaterThan(0);
  await expect(page.locator('#tuning-panel')).toHaveCount(0);
});

// Run.ts fit() sizes the backing store in device pixels and the CSS box to that
// divided by DPR. Phaser only writes the CSS size in some paths, so a squashed
// canvas (CSS still at the config's 180×320) once slipped through at DPR 1.
const canvasSizes = (page: Page) =>
  page.evaluate(() => {
    const canvas = window.game?.canvas;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    return {
      width: canvas.width,
      height: canvas.height,
      xRatio: rect.width / canvas.width,
      yRatio: rect.height / canvas.height,
    };
  });

const expectCanvasFits = async (
  page: Page,
  backing: { width: number; height: number },
  devicePixelRatio: number,
) => {
  await expect.poll(async () => (await canvasSizes(page)) ?? {}).toMatchObject(backing);
  const sizes = await canvasSizes(page);
  expect(sizes?.xRatio).toBeCloseTo(1 / devicePixelRatio, 5);
  expect(sizes?.yRatio).toBeCloseTo(1 / devicePixelRatio, 5);
};

test('canvas CSS size is its backing size over DPR, on load and after a resize', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  // 720 device px tall: scale 2, a 360 native px tall view.
  await expectCanvasFits(page, { width: 360, height: 720 }, 1);

  await page.setViewportSize({ width: 400, height: 900 });
  // Scale 2 again, but now the tallest 400 native px view.
  await expectCanvasFits(page, { width: 360, height: 800 }, 1);
});

test.describe('at DPR 2', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 390, height: 844 } });

  test('canvas CSS size is its backing size over DPR', async ({ page }) => {
    await page.goto('./');
    // 780×1688 device px: scale 4, a 400 native px tall view.
    await expectCanvasFits(page, { width: 720, height: 1600 }, 2);
  });
});
