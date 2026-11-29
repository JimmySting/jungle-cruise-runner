// pnpm art:preview <sprite>
//
// Renders every frame of art/<sprite>.grid at 8x, once over a water tile and
// once over a checkerboard, into art/preview/<sprite>/ (gitignored, ADR 0003).
// Review the images, then clean up by editing the grid text and rerunning.

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { previewSprite } from './art.ts';

const ART_DIR = join(import.meta.dirname, '..', 'art');
const PREVIEW_DIR = join(ART_DIR, 'preview');

const fail = (message: string): never => {
  console.error(`art:preview: ${message}`);
  process.exit(1);
};

const sprite = process.argv[2];
if (!sprite) fail('usage: pnpm art:preview <sprite>');

const result = await previewSprite(ART_DIR, sprite!);
const images = result.ok ? result.images : fail(result.errors.join('\n'));

// Render first, so a broken grid keeps the last good previews.
const outDir = join(PREVIEW_DIR, sprite!);
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
for (const { file, png } of images) {
  const path = join(outDir, file);
  await writeFile(path, png);
  console.log(`wrote ${relative('.', path)}`);
}
