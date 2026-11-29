import { copyFile, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, createLogger, createServer, type Logger, type ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { artPlugin } from './art-plugin.ts';

const REPO_ART = join(import.meta.dirname, '..', 'art');
const GOOD_GRID = 'size 1 1\nanim idle 1 1\n\nk\n';
const BAD_GRID = 'size 2 1\nanim idle 1 1\n\nk?\n\nkk\n';
const BAD_GRID_ERRORS = [
  'bad.grid:4: "?" is not in the palette',
  'bad.grid:2: has 2 frames, anims need 1',
];

let root: string;
let artDir: string;

beforeEach(async () => {
  // realpath: the watcher reports resolved paths, and macOS tmpdir is a symlink.
  root = await realpath(await mkdtemp(join(tmpdir(), 'art-plugin-')));
  artDir = join(root, 'art');
  await mkdir(artDir);
  await writeFile(join(root, 'index.html'), '<!doctype html><title>t</title>');
  await copyFile(join(REPO_ART, 'palette.txt'), join(artDir, 'palette.txt'));
  await copyFile(join(REPO_ART, 'palette.hex'), join(artDir, 'palette.hex'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** A logger that records error messages instead of printing them. */
function recordingLogger(): Logger & { errors: string[] } {
  const logger = createLogger('silent');
  const errors: string[] = [];
  return { ...logger, errors, error: (msg) => void errors.push(msg) };
}

describe('artPlugin in vite build', () => {
  test('emits the sheet and atlas from good grids', async () => {
    await writeFile(join(artDir, 'dot.grid'), GOOD_GRID);

    const output = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [artPlugin()],
      build: { write: false },
    });

    const files = (Array.isArray(output) ? output : [output]).flatMap((o) =>
      'output' in o ? o.output.map((f) => f.fileName) : [],
    );
    expect(files).toEqual(expect.arrayContaining(['atlas.png', 'atlas.json']));
  });

  test('fails with every error the art build reports', async () => {
    await writeFile(join(artDir, 'bad.grid'), BAD_GRID);

    const failure = build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [artPlugin()],
      build: { write: false },
    });

    await expect(failure).rejects.toThrow(BAD_GRID_ERRORS[0]);
    await expect(failure).rejects.toThrow(BAD_GRID_ERRORS[1]);
  });
});

describe('artPlugin in the dev server', () => {
  let server: ViteDevServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  test('serves the messages for a bad grid, then recovers once it is fixed', async () => {
    await writeFile(join(artDir, 'bad.grid'), BAD_GRID);
    const logger = recordingLogger();
    server = await createServer({
      root,
      configFile: false,
      customLogger: logger,
      plugins: [artPlugin()],
      server: { port: 0, strictPort: false, hmr: false },
    });
    await server.listen();
    const url = `${server.resolvedUrls!.local[0]!}atlas.json`;

    const broken = await fetch(url);
    expect(broken.status).toBe(500);
    expect((await broken.text()).split('\n')).toEqual(BAD_GRID_ERRORS);
    expect(logger.errors.join('\n')).toContain(BAD_GRID_ERRORS[0]);
    expect(logger.errors.join('\n')).toContain(BAD_GRID_ERRORS[1]);

    await writeFile(join(artDir, 'bad.grid'), GOOD_GRID);

    await vi.waitFor(
      async () => {
        const fixed = await fetch(url);
        expect(fixed.status).toBe(200);
        expect(Object.keys((await fixed.json()) as object)).toContain('frames');
      },
      { timeout: 5000, interval: 50 },
    );
  });
});
