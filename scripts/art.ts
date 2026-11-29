import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { encodePng } from './png.ts';

/** File names the sheet and atlas are served and emitted under, next to `index.html`. */
export const ATLAS_IMAGE = 'atlas.png';
export const ATLAS_JSON = 'atlas.json';

const PALETTE_FILE = 'palette.txt';
const GRID_EXT = '.grid';

/** Whether a file name is one `buildArt` reads (editor temp files are not). */
export const isArtSource = (fileName: string): boolean =>
  fileName === PALETTE_FILE || isGridFile(fileName);

const isGridFile = (fileName: string): boolean =>
  fileName.endsWith(GRID_EXT) && !fileName.startsWith('.');
const TRANSPARENT = '.';
/** Transparent gap around every frame so neighbours never bleed when scaled. */
const PADDING = 1;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasFrame {
  frame: Rect;
  rotated: false;
  trimmed: false;
  spriteSourceSize: Rect;
  sourceSize: { w: number; h: number };
}

export interface AtlasAnimation {
  /** `<sprite>/<animation>`, e.g. `launch/bob`. */
  key: string;
  /** Frame keys in play order. */
  frames: string[];
  frameRate: number;
}

/**
 * Phaser JSON Hash atlas. Phaser copies every top-level key except `frames`
 * onto the texture's `customData`, which is how `animations` reaches the game.
 */
export interface Atlas {
  frames: Record<string, AtlasFrame>;
  animations: AtlasAnimation[];
  meta: { image: string; format: 'RGBA8888'; size: { w: number; h: number }; scale: '1' };
}

export interface ArtBuild {
  png: Uint8Array;
  atlas: Atlas;
}

type Rgba = readonly [number, number, number, number];

interface Sprite {
  name: string;
  width: number;
  height: number;
  animations: { name: string; frameCount: number; frameRate: number }[];
  /** Each frame is `height` rows of `width` palette characters. */
  frames: string[][];
}

/**
 * Renders every sprite grid in `artDir` against `artDir/palette.txt` and packs
 * them into one sheet plus a Phaser atlas. Frames are keyed `<sprite>/<n>`.
 * Deterministic: the same files give byte-identical output.
 */
export async function buildArt(artDir: string): Promise<ArtBuild> {
  const palette = parsePalette(await readFile(join(artDir, PALETTE_FILE), 'utf8'));
  const gridFiles = (await readdir(artDir)).filter(isGridFile).sort();
  const sprites = await Promise.all(
    gridFiles.map(async (file) =>
      parseGrid(basename(file, GRID_EXT), await readFile(join(artDir, file), 'utf8'), palette),
    ),
  );
  return pack(sprites, palette);
}

function parsePalette(text: string): Map<string, Rgba> {
  const palette = new Map<string, Rgba>();
  let accent: string | undefined;
  for (const [i, line] of contentLines(text)) {
    const at = `${PALETTE_FILE}:${i + 1}`;
    const match = /^(\S)\s+([0-9a-fA-F]{6})(\s+accent)?$/.exec(line);
    if (!match) throw new Error(`${at}: expected "<char> <RRGGBB>" or "<char> <RRGGBB> accent"`);
    const [, char, hex, isAccent] = match as unknown as [string, string, string, string?];
    if (char === TRANSPARENT) throw new Error(`${at}: "." is transparent`);
    if (palette.has(char)) throw new Error(`${at}: duplicate "${char}"`);
    if (isAccent) {
      if (accent !== undefined) {
        throw new Error(`${at}: "${char}" is a second accent; only one colour is the crate accent`);
      }
      accent = char;
    }
    const n = parseInt(hex, 16);
    palette.set(char, [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, 0xff]);
  }
  return palette;
}

/** Non-blank, non-comment lines with their 0-based line index. */
function contentLines(text: string): [number, string][] {
  return text
    .split(/\r?\n/)
    .map((line, i): [number, string] => [i, line.trim()])
    .filter(([, line]) => line !== '' && !line.startsWith('#'));
}

/**
 * Grid file: `#` comments, a header of `size <w> <h>` and one or more
 * `anim <name> <frameCount> <frameRate>` lines, then the frames in animation
 * order, each `h` rows of `w` characters, separated by blank lines.
 */
function parseGrid(name: string, text: string, palette: Map<string, Rgba>): Sprite {
  const file = `${name}${GRID_EXT}`;
  const where = (i: number) => `${file}:${i + 1}`;
  const lines = text.split(/\r?\n/);
  let width = 0;
  let height = 0;
  const animations: Sprite['animations'] = [];

  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (line === '' || line.startsWith('#')) continue;
    const [keyword, ...args] = line.split(/\s+/);
    if (keyword === 'size' && args.length === 2) {
      [width, height] = args.map((a) => positiveInt(a, where(i))) as [number, number];
    } else if (keyword === 'anim' && args.length === 3) {
      const [animName, count, rate] = args as [string, string, string];
      animations.push({
        name: animName,
        frameCount: positiveInt(count, where(i)),
        frameRate: positiveInt(rate, where(i)),
      });
    } else if (args.length > 0) {
      // Frame rows never hold spaces. Hitboxes are game logic, not art (ADR 0002).
      throw new Error(`${where(i)}: unknown header "${line}"`);
    } else {
      break; // first frame row
    }
  }
  if (width === 0) throw new Error(`${file}: missing "size <w> <h>" header`);
  if (animations.length === 0) throw new Error(`${file}: missing "anim" header`);

  const frames: string[][] = [];
  let current: string[] = [];
  for (; i <= lines.length; i++) {
    const line = i < lines.length ? lines[i]!.trim() : '';
    if (line === '' || line.startsWith('#')) {
      if (current.length > 0) {
        if (current.length !== height) {
          throw new Error(`${where(i - 1)}: frame has ${current.length} rows, expected ${height}`);
        }
        frames.push(current);
        current = [];
      }
      continue;
    }
    if (line.length !== width) {
      throw new Error(`${where(i)}: row is ${line.length} wide, expected ${width}`);
    }
    for (const char of line) {
      if (char !== TRANSPARENT && !palette.has(char)) {
        throw new Error(`${where(i)}: "${char}" is not in the palette`);
      }
    }
    current.push(line);
  }

  const expected = animations.reduce((n, a) => n + a.frameCount, 0);
  if (frames.length !== expected) {
    throw new Error(`${file}: has ${frames.length} frames, anims need ${expected}`);
  }
  return { name, width, height, animations, frames };
}

function positiveInt(text: string, where: string): number {
  const n = Number(text);
  if (!Number.isInteger(n) || n <= 0)
    throw new Error(`${where}: "${text}" is not a positive integer`);
  return n;
}

/** One shelf per sprite (sorted by name), its frames left to right. */
function pack(sprites: Sprite[], palette: Map<string, Rgba>): ArtBuild {
  const sheetWidth = Math.max(
    1,
    ...sprites.map((s) => PADDING + s.frames.length * (s.width + PADDING)),
  );
  const sheetHeight = Math.max(
    1,
    sprites.reduce((y, s) => y + s.height + PADDING, PADDING),
  );
  const rgba = new Uint8Array(sheetWidth * sheetHeight * 4);
  const frames: Atlas['frames'] = {};
  const animations: AtlasAnimation[] = [];

  let y = PADDING;
  for (const sprite of sprites) {
    const { name, width: w, height: h } = sprite;
    sprite.frames.forEach((rows, n) => {
      const x = PADDING + n * (w + PADDING);
      frames[`${name}/${n}`] = {
        frame: { x, y, w, h },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w, h },
        sourceSize: { w, h },
      };
      rows.forEach((row, dy) => {
        [...row].forEach((char, dx) => {
          if (char === TRANSPARENT) return;
          rgba.set(palette.get(char)!, ((y + dy) * sheetWidth + x + dx) * 4);
        });
      });
    });

    let first = 0;
    for (const anim of sprite.animations) {
      animations.push({
        key: `${name}/${anim.name}`,
        frames: Array.from({ length: anim.frameCount }, (_, k) => `${name}/${first + k}`),
        frameRate: anim.frameRate,
      });
      first += anim.frameCount;
    }
    y += h + PADDING;
  }

  return {
    png: encodePng(sheetWidth, sheetHeight, rgba),
    atlas: {
      frames,
      animations,
      meta: {
        image: ATLAS_IMAGE,
        format: 'RGBA8888',
        size: { w: sheetWidth, h: sheetHeight },
        scale: '1',
      },
    },
  };
}
