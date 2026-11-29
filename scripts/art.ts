import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { encodePng } from './png.ts';

/** File names the sheet and atlas are served and emitted under, next to `index.html`. */
export const ATLAS_IMAGE = 'atlas.png';
export const ATLAS_JSON = 'atlas.json';

/** The locked palette's colours, one `RRGGBB` per line (Lospec's `.hex` format). */
const PALETTE_FILE = 'palette.hex';
/** The character map: one character per palette colour, shared by every grid. */
const CHAR_MAP_FILE = 'palette.txt';
const GRID_EXT = '.grid';

/** Whether a file name is one `buildArt` reads (editor temp files are not). */
export const isArtSource = (fileName: string): boolean =>
  fileName === PALETTE_FILE || fileName === CHAR_MAP_FILE || isGridFile(fileName);

const isGridFile = (fileName: string): boolean =>
  fileName.endsWith(GRID_EXT) && !fileName.startsWith('.');
const TRANSPARENT = '.';
/** The one sprite allowed to use the palette's reserved accent. */
const CRATE_SPRITE = 'crate';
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
  /** `<sprite>/<animation>`, e.g. `launch/still`. */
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
  ok: true;
  png: Uint8Array;
  atlas: Atlas;
}

/** Every problem found in one run, each `<file>:<line>: <problem>`. */
export interface ArtErrors {
  ok: false;
  errors: string[];
}

export type ArtResult = ArtBuild | ArtErrors;

type Rgba = readonly [number, number, number, number];

interface CharMap {
  /** Each character's colour. */
  rgba: Map<string, Rgba>;
  /** The repair crate's reserved accent character, if the map marks one. */
  accent: string | undefined;
}

interface Sprite {
  name: string;
  width: number;
  height: number;
  animations: { name: string; frameCount: number; frameRate: number }[];
  /** Each frame is `height` rows of `width` palette characters. */
  frames: string[][];
}

/** Collects problems; `where` names the file (and line) a problem is in. */
type Report = (where: string, problem: string) => void;

/**
 * Checks the character map `artDir/palette.txt` against the palette
 * `artDir/palette.hex`, renders every sprite grid in `artDir` through the map
 * and packs them into one sheet plus a Phaser atlas. Frames are keyed `<sprite>/<n>`.
 * Deterministic: the same files give byte-identical output. Bad input gives
 * every error found, not just the first, and no sheet.
 */
export async function buildArt(artDir: string): Promise<ArtResult> {
  const errors: string[] = [];
  const report: Report = (where, problem) => errors.push(`${where}: ${problem}`);

  const charMap = await loadCharMap(artDir, report);
  if (!charMap) return { ok: false, errors };
  const gridFiles = (await readdir(artDir)).filter(isGridFile).sort();
  const texts = await Promise.all(gridFiles.map((file) => readFile(join(artDir, file), 'utf8')));
  // Parse in file order once all reads land, so errors come in a stable order.
  const sprites = gridFiles.map((file, n) =>
    parseGrid(basename(file, GRID_EXT), texts[n]!, charMap, report),
  );
  if (errors.length > 0) return { ok: false, errors };
  return pack(
    sprites.filter((s) => s !== undefined),
    charMap.rgba,
  );
}

/** One preview image, named `<animation>-<k>-<background>.png`. */
export interface PreviewImage {
  file: string;
  png: Uint8Array;
}

export type PreviewResult = { ok: true; images: PreviewImage[] } | ArtErrors;

/** The sprite whose first frame is tiled behind the sprite in the water preview. */
const WATER_SPRITE = 'water';
/** Scale and transparent-pixel margin (in sprite pixels) of every preview. */
const PREVIEW_SCALE = 8;
const PREVIEW_MARGIN = 4;
/** Checkerboard cells, one per sprite pixel, light where x + y is even. Not palette colours. */
const CHECKER_LIGHT: Rgba = [0xe0, 0xe0, 0xe0, 0xff];
const CHECKER_DARK: Rgba = [0xa0, 0xa0, 0xa0, 0xff];

/**
 * Renders every frame of the sprite `name` in `artDir` at 8×, once over the
 * water tile (`water.grid`) and once over a checkerboard, with a margin so
 * the silhouette's edge shows against both. Bad input gives the art build's
 * own errors, every one found, and no images.
 */
export async function previewSprite(artDir: string, name: string): Promise<PreviewResult> {
  const file = name + GRID_EXT;
  if (!isGridFile(file) || basename(file) !== file) {
    return {
      ok: false,
      errors: [`"${name}" is not a sprite name; pass a grid's name without "${GRID_EXT}"`],
    };
  }
  const errors: string[] = [];
  const report: Report = (where, problem) => errors.push(`${where}: ${problem}`);

  const charMap = await loadCharMap(artDir, report);
  const spriteText = await readRequired(artDir, file, report);
  const waterText =
    name === WATER_SPRITE
      ? spriteText
      : await readRequired(artDir, WATER_SPRITE + GRID_EXT, report);
  if (!charMap || spriteText === undefined || waterText === undefined) return { ok: false, errors };
  const sprite = parseGrid(name, spriteText, charMap, report);
  const water =
    name === WATER_SPRITE ? sprite : parseGrid(WATER_SPRITE, waterText, charMap, report);
  if (errors.length > 0 || !sprite || !water) return { ok: false, errors };

  const palette = charMap.rgba;
  const w = (sprite.width + 2 * PREVIEW_MARGIN) * PREVIEW_SCALE;
  const h = (sprite.height + 2 * PREVIEW_MARGIN) * PREVIEW_SCALE;
  const backgrounds: Record<string, () => Uint8Array> = {
    water: () => tiled(w, h, water.frames[0]!, palette),
    checker: () => checkerboard(w, h),
  };

  const images: PreviewImage[] = [];
  let frameIndex = 0;
  for (const anim of sprite.animations) {
    for (let k = 0; k < anim.frameCount; k++, frameIndex++) {
      const rows = sprite.frames[frameIndex]!;
      for (const [background, draw] of Object.entries(backgrounds)) {
        const rgba = draw();
        paint(rgba, w, PREVIEW_MARGIN, PREVIEW_MARGIN, rows, palette, PREVIEW_SCALE);
        images.push({ file: `${anim.name}-${k}-${background}.png`, png: encodePng(w, h, rgba) });
      }
    }
  }
  return { ok: true, images };
}

/** Reads `artDir/file`, reporting it as missing instead of throwing. */
async function readRequired(
  artDir: string,
  file: string,
  report: Report,
): Promise<string | undefined> {
  try {
    return await readFile(join(artDir, file), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    report(file, 'missing');
    return undefined;
  }
}

/**
 * Reads the palette and character map and checks one against the other.
 * `undefined` only when either file is missing; other problems are reported.
 */
async function loadCharMap(artDir: string, report: Report): Promise<CharMap | undefined> {
  const paletteText = await readRequired(artDir, PALETTE_FILE, report);
  const charMapText = await readRequired(artDir, CHAR_MAP_FILE, report);
  if (paletteText === undefined || charMapText === undefined) return undefined;
  return parseCharMap(charMapText, parsePalette(paletteText, report), report);
}

/** Each palette colour, lowercase, mapped to the 0-based line it is on. */
function parsePalette(text: string, report: Report): Map<string, number> {
  const lineOf = new Map<string, number>();
  for (const [i, line] of contentLines(text)) {
    const at = `${PALETTE_FILE}:${i + 1}`;
    const colour = line.toLowerCase();
    if (!/^[0-9a-f]{6}$/.test(colour)) report(at, 'expected "<RRGGBB>"');
    else if (lineOf.has(colour)) report(at, `duplicate ${colour}`);
    else lineOf.set(colour, i);
  }
  return lineOf;
}

/** Parses the character map, which must give every palette colour exactly one character. */
function parseCharMap(text: string, palette: Map<string, number>, report: Report): CharMap {
  const rgba = new Map<string, Rgba>();
  const charOf = new Map<string, string>();
  let accent: string | undefined;
  for (const [i, line] of contentLines(text)) {
    const at = `${CHAR_MAP_FILE}:${i + 1}`;
    const match = /^(\S)\s+([0-9a-fA-F]{6})(\s+accent)?$/.exec(line);
    if (!match) {
      report(at, 'expected "<char> <RRGGBB>" or "<char> <RRGGBB> accent"');
      continue;
    }
    const [, char, hex, isAccent] = match as unknown as [string, string, string, string?];
    if (char === TRANSPARENT) {
      report(at, '"." is transparent');
      continue;
    }
    if (rgba.has(char)) {
      report(at, `duplicate "${char}"`);
      continue;
    }
    const colour = hex.toLowerCase();
    if (!palette.has(colour)) {
      report(at, `"${char}" ${colour} is not in ${PALETTE_FILE}`);
    } else if (charOf.has(colour)) {
      report(at, `"${char}" repeats ${colour}, already "${charOf.get(colour)}"`);
    } else {
      charOf.set(colour, char);
    }
    if (isAccent) {
      if (accent !== undefined) {
        report(at, `"${char}" is a second accent; only one colour is the crate accent`);
      } else {
        accent = char;
      }
    }
    const n = parseInt(hex, 16);
    rgba.set(char, [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, 0xff]);
  }
  for (const [colour, i] of palette) {
    if (!charOf.has(colour)) {
      report(`${PALETTE_FILE}:${i + 1}`, `${colour} has no character in ${CHAR_MAP_FILE}`);
    }
  }
  return { rgba, accent };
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
 * Returns `undefined` when the grid has errors, after reporting them all.
 */
function parseGrid(
  name: string,
  text: string,
  charMap: CharMap,
  report: Report,
): Sprite | undefined {
  const file = `${name}${GRID_EXT}`;
  const where = (i: number) => `${file}:${i + 1}`;
  let failed = false;
  const fail: Report = (at, problem) => {
    failed = true;
    report(at, problem);
  };
  const lines = text.split(/\r?\n/);
  let width = 0;
  let height = 0;
  const animations: Sprite['animations'] = [];
  let firstAnimLine = 0;
  let hasSize = false;

  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (line === '' || line.startsWith('#')) continue;
    const [keyword, ...args] = line.split(/\s+/);
    if (keyword === 'size' && args.length === 2) {
      hasSize = true;
      [width, height] = args.map((a) => positiveInt(a, where(i), fail)) as [number, number];
    } else if (keyword === 'anim' && args.length === 3) {
      const [animName, count, rate] = args as [string, string, string];
      if (animations.length === 0) firstAnimLine = i;
      animations.push({
        name: animName,
        frameCount: positiveInt(count, where(i), fail),
        frameRate: positiveInt(rate, where(i), fail),
      });
    } else if (args.length > 0) {
      // Frame rows never hold spaces. Hitboxes are game logic, not art (ADR 0002).
      fail(where(i), `unknown header "${line}"`);
    } else {
      break; // first frame row
    }
  }
  if (width === 0 || height === 0) {
    if (!hasSize) fail(file, 'missing "size <w> <h>" header');
    return undefined; // rows can't be checked without a size
  }
  if (animations.length === 0) fail(file, 'missing "anim" header');

  const frames: string[][] = [];
  let current: string[] = [];
  let frameStart = 0;
  const frameName = () => `frame ${name}/${frames.length}`;
  for (; i <= lines.length; i++) {
    const line = i < lines.length ? lines[i]!.trim() : '';
    if (line === '' || line.startsWith('#')) {
      if (current.length > 0) {
        if (current.length !== height) {
          const rows = `${current.length} row${current.length === 1 ? '' : 's'}`;
          fail(where(frameStart), `${frameName()} has ${rows}, expected ${height}`);
        }
        frames.push(current);
        current = [];
      }
      continue;
    }
    if (current.length === 0) frameStart = i;
    if (line.length !== width) {
      fail(
        where(i),
        `${frameName()} row ${current.length + 1} is ${line.length} wide, expected ${width}`,
      );
    }
    for (const char of new Set(line)) {
      if (char !== TRANSPARENT && !charMap.rgba.has(char)) {
        fail(where(i), `"${char}" is not in the palette`);
      } else if (char === charMap.accent && name !== CRATE_SPRITE) {
        fail(
          where(i),
          `"${char}" is the repair crate's reserved accent; only ${CRATE_SPRITE}${GRID_EXT} may use it`,
        );
      }
    }
    current.push(line);
  }

  const expected = animations.reduce((n, a) => n + a.frameCount, 0);
  if (animations.length > 0 && frames.length !== expected) {
    fail(where(firstAnimLine), `has ${frames.length} frames, anims need ${expected}`);
  }
  return failed ? undefined : { name, width, height, animations, frames };
}

function positiveInt(text: string, where: string, report: Report): number {
  const n = Number(text);
  if (!Number.isInteger(n) || n <= 0) {
    report(where, `"${text}" is not a positive integer`);
    return 0;
  }
  return n;
}

/** One shelf per sprite (sorted by name), its frames left to right. */
/**
 * Paints `rows` of palette characters into an RGBA buffer `stride` pixels
 * wide, top-left at sprite pixel (x, y), each pixel a `scale`×`scale` block.
 * "." leaves what is underneath. Rows must already be checked against the palette.
 */
function paint(
  rgba: Uint8Array,
  stride: number,
  x: number,
  y: number,
  rows: readonly string[],
  palette: Map<string, Rgba>,
  scale = 1,
): void {
  rows.forEach((row, dy) => {
    [...row].forEach((char, dx) => {
      if (char === TRANSPARENT) return;
      const colour = palette.get(char)!;
      for (let by = 0; by < scale; by++) {
        const start = (((y + dy) * scale + by) * stride + (x + dx) * scale) * 4;
        for (let bx = 0; bx < scale; bx++) rgba.set(colour, start + bx * 4);
      }
    });
  });
}

/** `w`×`h` output pixels covered with `tile` at preview scale, repeating from the top-left. */
function tiled(
  w: number,
  h: number,
  tile: readonly string[],
  palette: Map<string, Rgba>,
): Uint8Array {
  const rgba = new Uint8Array(w * h * 4);
  const tileW = tile[0]!.length;
  const rows = Array.from({ length: h / PREVIEW_SCALE }, (_, y) => {
    const tileRow = tile[y % tile.length]!;
    return Array.from({ length: w / PREVIEW_SCALE }, (_, x) => tileRow[x % tileW]!).join('');
  });
  paint(rgba, w, 0, 0, rows, palette, PREVIEW_SCALE);
  return rgba;
}

function checkerboard(w: number, h: number): Uint8Array {
  const rgba = new Uint8Array(w * h * 4);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const even = (Math.floor(px / PREVIEW_SCALE) + Math.floor(py / PREVIEW_SCALE)) % 2 === 0;
      rgba.set(even ? CHECKER_LIGHT : CHECKER_DARK, (py * w + px) * 4);
    }
  }
  return rgba;
}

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
      paint(rgba, sheetWidth, x, y, rows, palette);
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
    ok: true,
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
