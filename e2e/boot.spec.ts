import { expect, test } from '@playwright/test';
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

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('plays a run to the incident report, then a tap on Again starts a new run', async ({
    page,
  }) => {
    // Seed 25 sinks a hands-off run in about 13 s (the pinned-seed test in src/core/session.test.ts).
    await page.goto('./?seed=25');
    const container = page.locator('#game-container');
    await expect(container).toHaveAttribute('data-phase', 'running');
    await expect(container).toHaveAttribute('data-phase', 'report', { timeout: 30_000 });

    // Where the Again button is on the page now: it moves while the report slides up.
    const findAgain = () =>
      page.evaluate(() => {
        const scene = window.game?.scene.getScene('Report');
        const canvas = window.game?.canvas;
        if (!scene || !canvas) return undefined;
        // The button sits inside the paper's containers, so search them all.
        type Node = Phaser.GameObjects.GameObject & { list?: Node[] };
        const find = (nodes: Node[]): Node | undefined => {
          for (const node of nodes) {
            if (node.name === 'again') return node;
            const inside = node.list && find(node.list);
            if (inside) return inside;
          }
          return undefined;
        };
        const button = find(scene.children.list) as Phaser.GameObjects.Rectangle | undefined;
        if (!button) return undefined;
        // World (native px) to backing-store px through the report's camera, then to CSS px.
        const bounds = button.getBounds();
        const camera = scene.cameras.main;
        const rect = canvas.getBoundingClientRect();
        return {
          x:
            rect.left +
            (bounds.centerX - camera.scrollX) * camera.zoom * (rect.width / canvas.width),
          y:
            rect.top +
            (bounds.centerY - camera.scrollY) * camera.zoom * (rect.height / canvas.height),
        };
      });

    // Taps during the input lockout (and before the paper has slid up) are ignored, so keep tapping until one counts.
    await expect(async () => {
      const again = await findAgain();
      expect(again).toBeDefined();
      await page.touchscreen.tap(again!.x, again!.y);
      await expect(container).toHaveAttribute('data-phase', 'running', { timeout: 200 });
    }).toPass({ timeout: 5000 });
    expect(Number(await container.getAttribute('data-distance'))).toBeLessThan(5);
  });
});
