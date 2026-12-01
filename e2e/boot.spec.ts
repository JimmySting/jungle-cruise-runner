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

test('opens on the title, and a key press starts a run whose distance grows within 2 s', async ({
  page,
}) => {
  await page.goto('./');
  // The scene mirrors the phase into data-phase and whole-metre distance into
  // data-distance (src/game/scenes/Run.ts).
  const container = page.locator('#game-container');
  await expect(container).toHaveAttribute('data-phase', 'title');
  await expect(container).toHaveAttribute('data-distance', '0');
  await page.keyboard.press('Space');
  await expect(container).toHaveAttribute('data-phase', 'running');
  await expect
    .poll(async () => Number((await container.getAttribute('data-distance')) ?? NaN), {
      timeout: 2000,
    })
    .toBeGreaterThan(0);
});

test('plays through one AudioContext of its own, with Phaser audio off', async ({ page }) => {
  // Counts every AudioContext the page builds, ZzFX's included (ADR 0004).
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const counted = window as unknown as { audioContexts: number };
    counted.audioContexts = 0;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        counted.audioContexts++;
      }
    };
  });
  await page.goto('./');
  const container = page.locator('#game-container');
  await expect(container).toHaveAttribute('data-phase', 'title');
  // A first gesture unlocks the sound (and starts the run); still the one context after it.
  await page.mouse.click(10, 10);
  const audio = await page.evaluate(() => ({
    contexts: (window as unknown as { audioContexts: number }).audioContexts,
    phaserNoAudio: window.game?.config.audio.noAudio,
  }));
  expect(audio).toEqual({ contexts: 1, phaserNoAudio: true });
});

test('Esc on the incident report goes to the title, which waits for the next key press', async ({
  page,
}) => {
  // Seed 25 sinks a hands-off run in about 13 s (the pinned-seed test in src/core/session.test.ts).
  await page.goto('./?seed=25');
  const container = page.locator('#game-container');
  await expect(container).toHaveAttribute('data-phase', 'title');
  await page.keyboard.press('Space');
  await expect(container).toHaveAttribute('data-phase', 'report', { timeout: 30_000 });
  // Presses during the input lockout are ignored, so keep pressing until one counts.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(container).toHaveAttribute('data-phase', 'title', { timeout: 200 });
  }).toPass({ timeout: 5000 });
  // The Esc that opened the title never starts a run as well.
  await page.waitForTimeout(500);
  await expect(container).toHaveAttribute('data-phase', 'title');
  await expect(container).toHaveAttribute('data-distance', '0');
  await page.keyboard.press('Space');
  await expect(container).toHaveAttribute('data-phase', 'running');
});

/**
 * Where a named game object in `sceneKey` is on the page, in CSS px, or
 * nothing while it isn't there. Searches inside containers too.
 */
const findNamed = (page: Page, sceneKey: string, name: string) =>
  page.evaluate(
    ({ sceneKey, name }) => {
      const game = window.game;
      if (!game?.scene.isActive(sceneKey)) return undefined;
      const scene = game.scene.getScene(sceneKey);
      const canvas = game.canvas;
      if (!scene || !canvas) return undefined;
      type Node = Phaser.GameObjects.GameObject & { list?: Node[] };
      const find = (nodes: Node[]): Node | undefined => {
        for (const node of nodes) {
          if (node.name === name) return node;
          const inside = node.list && find(node.list);
          if (inside) return inside;
        }
        return undefined;
      };
      const object = find(scene.children.list) as Phaser.GameObjects.Rectangle | undefined;
      if (!object) return undefined;
      // World (native px) to backing-store px through the scene's camera, then to CSS px.
      const bounds = object.getBounds();
      const camera = scene.cameras.main;
      const rect = canvas.getBoundingClientRect();
      return {
        x:
          rect.left + (bounds.centerX - camera.scrollX) * camera.zoom * (rect.width / canvas.width),
        y:
          rect.top +
          (bounds.centerY - camera.scrollY) * camera.zoom * (rect.height / canvas.height),
      };
    },
    { sceneKey, name },
  );

/** Whether the MUTED marker shows in `sceneKey`. */
const mutedMarkerShows = (page: Page, sceneKey: string) =>
  page.evaluate((sceneKey) => {
    const scene = window.game?.scene.getScene(sceneKey);
    return (
      scene?.children.list.some(
        (node) =>
          node instanceof Object &&
          'text' in node &&
          (node as Phaser.GameObjects.BitmapText).text === 'MUTED' &&
          (node as Phaser.GameObjects.BitmapText).visible,
      ) ?? false
    );
  }, sceneKey);

for (const [name, attribute, other] of [
  ['music-toggle', 'data-music', 'data-sfx'],
  ['sfx-toggle', 'data-sfx', 'data-music'],
] as const) {
  test(`a click on the ${name} flips it without starting the run, and it survives a reload`, async ({
    page,
  }) => {
    await page.goto('./');
    const container = page.locator('#game-container');
    await expect(container).toHaveAttribute('data-phase', 'title');
    await expect(container).toHaveAttribute(attribute, 'on');
    await expect(container).toHaveAttribute(other, 'on');
    const toggle = await findNamed(page, 'Title', name);
    expect(toggle).toBeDefined();
    await page.mouse.click(toggle!.x, toggle!.y);
    await expect(container).toHaveAttribute(attribute, 'off');
    await expect(container).toHaveAttribute(other, 'on');
    await page.waitForTimeout(300);
    await expect(container).toHaveAttribute('data-phase', 'title');
    await expect(container).toHaveAttribute('data-distance', '0');

    await page.reload();
    await expect(container).toHaveAttribute('data-phase', 'title');
    await expect(container).toHaveAttribute(attribute, 'off');
  });
}

test('M mutes on the title without starting the run, and mutes and unmutes mid-run and on the report', async ({
  page,
}) => {
  // Seed 25 sinks a hands-off run in about 13 s (the pinned-seed test in src/core/session.test.ts).
  await page.goto('./?seed=25');
  const container = page.locator('#game-container');
  await expect(container).toHaveAttribute('data-phase', 'title');
  await expect(container).toHaveAttribute('data-muted', 'false');
  expect(await mutedMarkerShows(page, 'Title')).toBe(false);
  await page.keyboard.press('m');
  await expect(container).toHaveAttribute('data-muted', 'true');
  await expect.poll(() => mutedMarkerShows(page, 'Title')).toBe(true);
  await expect(container).toHaveAttribute('data-phase', 'title');

  await page.keyboard.press('Space');
  await expect(container).toHaveAttribute('data-phase', 'running');
  await page.keyboard.press('m');
  await expect(container).toHaveAttribute('data-muted', 'false');
  await page.keyboard.press('m');
  await expect(container).toHaveAttribute('data-muted', 'true');
  await expect(container).toHaveAttribute('data-music', 'on');
  await expect(container).toHaveAttribute('data-sfx', 'on');

  await expect(container).toHaveAttribute('data-phase', 'report', { timeout: 30_000 });
  await expect.poll(() => mutedMarkerShows(page, 'Report')).toBe(true);
  await page.keyboard.press('m');
  await expect(container).toHaveAttribute('data-muted', 'false');
  await expect.poll(() => mutedMarkerShows(page, 'Report')).toBe(false);
});

test('production build has no tuning panel', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#game-container canvas')).toBeVisible();
  // The panel mounts after the game starts (src/main.ts), so wait for the title first.
  await expect(page.locator('#game-container')).toHaveAttribute('data-phase', 'title');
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

test.describe('on a touch screen', () => {
  // Upright: a touch screen wider than tall is landscape, which starts no run (TURN ME UPRIGHT).
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('a tap on the title starts a run, which plays to the incident report, then a tap on Again starts a new run', async ({
    page,
  }) => {
    // Seed 25 sinks a hands-off run in about 13 s (the pinned-seed test in src/core/session.test.ts).
    await page.goto('./?seed=25');
    const container = page.locator('#game-container');
    await expect(container).toHaveAttribute('data-phase', 'title');
    const canvas = await page.locator('#game-container canvas').boundingBox();
    // A tap anywhere: low on the screen, below the launch, as a thumb would.
    await page.touchscreen.tap(canvas!.x + canvas!.width / 2, canvas!.y + canvas!.height * 0.9);
    await expect(container).toHaveAttribute('data-phase', 'running');
    await expect(container).toHaveAttribute('data-phase', 'report', { timeout: 30_000 });

    // Where the Again button is on the page now: it moves while the report slides up.
    const findAgain = () => findNamed(page, 'Report', 'again');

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
