import { copyFile, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { buildArt, previewSprite, type ArtBuild, type PreviewImage } from './art.ts';
import { decodePng, pixelAt, type DecodedPng } from './test/decode-png.ts';

const REPO_ART = join(import.meta.dirname, '..', 'art');
const TRANSPARENT = '00000000';

let artDir: string;

/** Builds `artDir`, failing the test if the build reports errors. */
async function build(): Promise<ArtBuild> {
  const result = await buildArt(artDir);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result;
}

/** Builds `artDir`, failing the test if the build succeeds. */
async function errors(): Promise<string[]> {
  const result = await buildArt(artDir);
  if (result.ok) throw new Error('expected the art build to fail');
  return result.errors;
}

/** Previews `name` in `artDir`, failing the test if it reports errors. */
async function preview(name: string): Promise<PreviewImage[]> {
  const result = await previewSprite(artDir, name);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result.images;
}

beforeEach(async () => {
  artDir = await mkdtemp(join(tmpdir(), 'art-'));
  await copyFile(join(REPO_ART, 'palette.txt'), join(artDir, 'palette.txt'));
  await copyFile(join(REPO_ART, 'palette.hex'), join(artDir, 'palette.hex'));
});

afterEach(async () => {
  await rm(artDir, { recursive: true, force: true });
});

// 3x2, two frames: frame 0 is outline/red/outline over clear/white/blue,
// frame 1 is all clear except a yellow bottom-right pixel.
const FLAG = `# test sprite
size 3 2
anim wave 2 6

krk
.wU

...
..y
`;

describe('buildArt', () => {
  test('paints each frame pixel its palette colour and leaves "." transparent', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);

    const { png, atlas } = await build();
    const sheet = decodePng(png);
    const f0 = atlas.frames['flag/0']!.frame;
    const f1 = atlas.frames['flag/1']!.frame;

    const at = (f: { x: number; y: number }, x: number, y: number) =>
      pixelAt(sheet, f.x + x, f.y + y);
    expect([at(f0, 0, 0), at(f0, 1, 0), at(f0, 2, 0)]).toEqual([
      '10121cff',
      'ec273fff',
      '10121cff',
    ]);
    expect([at(f0, 0, 1), at(f0, 1, 1), at(f0, 2, 1)]).toEqual([
      TRANSPARENT,
      'ffffffff',
      '3859b3ff',
    ]);
    expect([at(f1, 0, 0), at(f1, 1, 0), at(f1, 2, 0), at(f1, 0, 1), at(f1, 1, 1)]).toEqual(
      Array(5).fill(TRANSPARENT),
    );
    expect(at(f1, 2, 1)).toBe('f3a833ff');
  });

  test('renders the real launch grid: every pixel its palette colour, "." transparent', async () => {
    await copyFile(join(REPO_ART, 'launch.grid'), join(artDir, 'launch.grid'));
    const palette = new Map(
      (await readFile(join(REPO_ART, 'palette.txt'), 'utf8'))
        .split('\n')
        .filter((line) => /^\S \S{6}$/.test(line))
        .map((line) => [line[0]!, `${line.slice(2)}ff`]),
    );
    // Frame rows as written in the file: every 24-row run of 16-wide rows.
    const rows = (await readFile(join(REPO_ART, 'launch.grid'), 'utf8'))
      .split('\n')
      .filter((line) => /^[^\s#]{16}$/.test(line));
    const frameRows = [rows.slice(0, 24), rows.slice(24, 48)];

    const { png, atlas } = await build();
    const sheet = decodePng(png);

    frameRows.forEach((grid, n) => {
      const { x, y, w, h } = atlas.frames[`launch/${n}`]!.frame;
      expect([w, h]).toEqual([16, 24]);
      grid.forEach((row, dy) =>
        [...row].forEach((char, dx) => {
          const expected = char === '.' ? TRANSPARENT : palette.get(char);
          expect(pixelAt(sheet, x + dx, y + dy), `launch/${n} (${dx},${dy})`).toBe(expected);
        }),
      );
    });
    // Spot checks against the palette's literal colours.
    const f0 = atlas.frames['launch/0']!.frame;
    expect(pixelAt(sheet, f0.x + 7, f0.y)).toBe('10121cff'); // stack top, k
    expect(pixelAt(sheet, f0.x + 7, f0.y + 2)).toBe('ec273fff'); // r
  });

  test('every pixel outside the frame rectangles is transparent', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);
    await copyFile(join(REPO_ART, 'launch.grid'), join(artDir, 'launch.grid'));

    const { png, atlas } = await build();
    const sheet = decodePng(png);
    expect([sheet.width, sheet.height]).toEqual([atlas.meta.size.w, atlas.meta.size.h]);

    const rects = Object.values(atlas.frames).map((f) => f.frame);
    const inside = (px: number, py: number) =>
      rects.some(({ x, y, w, h }) => px >= x && px < x + w && py >= y && py < y + h);
    for (let py = 0; py < sheet.height; py++) {
      for (let px = 0; px < sheet.width; px++) {
        if (!inside(px, py)) expect(pixelAt(sheet, px, py), `(${px},${py})`).toBe(TRANSPARENT);
      }
    }
    // Rectangles never overlap.
    for (const [i, a] of rects.entries()) {
      for (const b of rects.slice(i + 1)) {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  test("carries each sprite's animations, frames in order, and frame rates", async () => {
    await writeFile(
      join(artDir, 'duck.grid'),
      `size 1 1\nanim idle 1 2\nanim squeak 3 12\n\ny\n\no\n\nY\n\nw\n`,
    );
    await copyFile(join(REPO_ART, 'launch.grid'), join(artDir, 'launch.grid'));

    const { atlas } = await build();

    expect(atlas.animations).toEqual([
      { key: 'duck/idle', frames: ['duck/0'], frameRate: 2 },
      { key: 'duck/squeak', frames: ['duck/1', 'duck/2', 'duck/3'], frameRate: 12 },
      { key: 'launch/bob', frames: ['launch/0', 'launch/1'], frameRate: 4 },
    ]);
    expect(Object.keys(atlas.frames).sort()).toEqual([
      'duck/0',
      'duck/1',
      'duck/2',
      'duck/3',
      'launch/0',
      'launch/1',
    ]);
    expect(atlas.meta.image).toBe('atlas.png');
  });

  test('is byte-identical across two runs', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);
    await copyFile(join(REPO_ART, 'launch.grid'), join(artDir, 'launch.grid'));

    const first = await build();
    const second = await build();

    expect(Buffer.from(second.png).equals(Buffer.from(first.png))).toBe(true);
    expect(JSON.stringify(second.atlas)).toBe(JSON.stringify(first.atlas));
  });

  test('rejects a character that is not in the palette', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 2 1\nanim idle 1 1\n\nk?\n');

    expect(await errors()).toEqual(['bad.grid:4: "?" is not in the palette']);
  });

  test('rejects header lines it does not know, such as a hitbox (ADR 0002)', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 1 1\nanim idle 1 1\nhitbox 0 0 1 1\n\nk\n');

    expect(await errors()).toEqual(['bad.grid:3: unknown header "hitbox 0 0 1 1"']);
  });

  test('accepts one palette colour marked as the accent, painted on the crate', async () => {
    await writeFile(join(artDir, 'palette.hex'), '000000\ncc99ff\n');
    await writeFile(join(artDir, 'palette.txt'), 'k 000000\na cc99ff accent\n');
    await writeFile(join(artDir, 'crate.grid'), 'size 2 1\nanim idle 1 1\n\nka\n');

    const { png, atlas } = await build();
    const { x, y } = atlas.frames['crate/0']!.frame;

    expect(pixelAt(decodePng(png), x + 1, y)).toBe('cc99ffff');
  });

  test("rejects the repair crate's accent in any sprite but the crate", async () => {
    await writeFile(join(artDir, 'crate.grid'), 'size 2 1\nanim idle 1 1\n\nka\n');
    await writeFile(join(artDir, 'snake.grid'), 'size 2 2\nanim idle 1 1\n\nkk\nak\n');

    expect(await errors()).toEqual([
      `snake.grid:5: "a" is the repair crate's reserved accent; only crate.grid may use it`,
    ]);
  });

  test('rejects a second colour marked as the accent', async () => {
    await writeFile(join(artDir, 'palette.hex'), 'cc99ff\n6dead6\n');
    await writeFile(join(artDir, 'palette.txt'), 'a cc99ff accent\nb 6dead6 accent\n');

    expect(await errors()).toEqual([
      'palette.txt:2: "b" is a second accent; only one colour is the crate accent',
    ]);
  });

  test('rejects a palette line with an unknown trailing word', async () => {
    await writeFile(join(artDir, 'palette.hex'), '');
    await writeFile(join(artDir, 'palette.txt'), 'a cc99ff crate\n');

    expect(await errors()).toEqual([
      'palette.txt:1: expected "<char> <RRGGBB>" or "<char> <RRGGBB> accent"',
    ]);
  });

  test('rejects a row that is too short or too long, naming the frame', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 3 2\nanim idle 2 1\n\nkkk\nkk\n\nkkk\nkkkk\n');

    expect(await errors()).toEqual([
      'bad.grid:5: frame bad/0 row 2 is 2 wide, expected 3',
      'bad.grid:8: frame bad/1 row 2 is 4 wide, expected 3',
    ]);
  });

  test('rejects a frame of the wrong height, naming the frame', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 1 2\nanim idle 3 1\n\nk\nk\n\nk\n\nk\nk\nk\n');

    expect(await errors()).toEqual([
      'bad.grid:7: frame bad/1 has 1 row, expected 2',
      'bad.grid:9: frame bad/2 has 3 rows, expected 2',
    ]);
  });

  test("rejects a frame count that doesn't match the header's animations", async () => {
    await writeFile(join(artDir, 'few.grid'), 'size 1 1\nanim idle 1 1\nanim swim 2 8\n\nk\n\nk\n');
    await writeFile(
      join(artDir, 'many.grid'),
      '# extra frame\nsize 1 1\nanim idle 1 1\n\nk\n\nk\n',
    );

    expect(await errors()).toEqual([
      'few.grid:2: has 2 frames, anims need 3',
      'many.grid:3: has 2 frames, anims need 1',
    ]);
  });

  test('reports every error in one run, across files, not just the first', async () => {
    await writeFile(join(artDir, 'a.grid'), 'size 2 1\nanim idle 1 1\n\nk?\n');
    await writeFile(join(artDir, 'b.grid'), 'size 2 2\nanim idle 1 1\n\n!k\nk$\n');

    expect(await errors()).toEqual([
      'a.grid:4: "?" is not in the palette',
      'b.grid:4: "!" is not in the palette',
      'b.grid:5: "$" is not in the palette',
    ]);
  });

  test('rejects a character map that misses a palette colour', async () => {
    await writeFile(join(artDir, 'palette.hex'), '10121c\nec273f\nFFFFFF\n');
    await writeFile(join(artDir, 'palette.txt'), '# no white\nk 10121c\nr EC273F\n');

    expect(await errors()).toEqual(['palette.hex:3: ffffff has no character in palette.txt']);
  });

  test('rejects a character map that adds a colour, or maps one colour twice', async () => {
    await writeFile(join(artDir, 'palette.hex'), '10121c\n');
    await writeFile(join(artDir, 'palette.txt'), 'k 10121c\nz 123456\nK 10121C\n');

    expect(await errors()).toEqual([
      'palette.txt:2: "z" 123456 is not in palette.hex',
      'palette.txt:3: "K" repeats 10121c, already "k"',
    ]);
  });

  test('reports a missing palette file instead of throwing', async () => {
    await unlink(join(artDir, 'palette.hex'));

    expect(await errors()).toEqual(['palette.hex: missing']);
  });

  test('the committed character map covers the committed palette exactly', async () => {
    const hexes = (await readFile(join(REPO_ART, 'palette.hex'), 'utf8')).trim().split('\n');

    expect(hexes).toHaveLength(42); // Lospec500 (#47)
    expect(hexes).toContain('cc99ff');
    await build();
  });

  test('ignores hidden files, such as editor temp copies of a grid', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);
    await writeFile(join(artDir, '.!123!flag.grid'), 'half-written');

    const { atlas } = await build();

    expect(atlas.animations.map((a) => a.key)).toEqual(['flag/wave']);
  });
});

describe('previewSprite', () => {
  beforeEach(async () => {
    await copyFile(join(REPO_ART, 'water.grid'), join(artDir, 'water.grid'));
  });

  test('writes every frame at 8x with a 4 sprite-pixel margin, once on water and once on a checkerboard', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);

    const images = await preview('flag');

    expect(images.map((i) => i.file)).toEqual([
      'wave-0-water.png',
      'wave-0-checker.png',
      'wave-1-water.png',
      'wave-1-checker.png',
    ]);
    for (const { png } of images) {
      const { width, height } = decodePng(png);
      expect([width, height]).toEqual([(3 + 8) * 8, (2 + 8) * 8]);
    }
  });

  test('paints sprite pixels in 8x8 blocks and shows the background through "."', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);

    const [water, checker] = (await preview('flag')).map((i) => decodePng(i.png));
    // Every pixel of the 8x8 block for sprite pixel (sx, sy), offset by the 4 px margin.
    const block = (png: DecodedPng, sx: number, sy: number) => {
      const colours = new Set<string>();
      for (let dy = 0; dy < 8; dy++) {
        for (let dx = 0; dx < 8; dx++) {
          colours.add(pixelAt(png, (4 + sx) * 8 + dx, (4 + sy) * 8 + dy));
        }
      }
      return [...colours];
    };

    for (const png of [water!, checker!]) {
      expect(block(png, 1, 0)).toEqual(['ec273fff']); // r
      expect(block(png, 2, 1)).toEqual(['3859b3ff']); // U
    }
    // Checkerboard: one cell per sprite pixel, light where x + y is even.
    expect(block(checker!, -4, -4)).toEqual(['e0e0e0ff']);
    expect(block(checker!, -3, -4)).toEqual(['a0a0a0ff']);
    expect(block(checker!, 0, 1)).toEqual(['a0a0a0ff']); // "." at (0,1)
    // Water: the repo's water.grid tile from the image's top-left, dark blue with lighter ripples.
    expect(block(water!, -4, -4)).toEqual(['3859b3ff']);
    expect(block(water!, -1, -2)).toEqual(['3388deff']);
    expect(block(water!, 0, 1)).toEqual(['3859b3ff']); // "." at (0,1)
  });

  test('reports a sprite with no grid as missing', async () => {
    expect(await previewSprite(artDir, 'hippo')).toEqual({
      ok: false,
      errors: ['hippo.grid: missing'],
    });
  });

  test('rejects a name that is a path, not a sprite', async () => {
    expect(await previewSprite(artDir, '../art/launch')).toEqual({
      ok: false,
      errors: ['"../art/launch" is not a sprite name; pass a grid\'s name without ".grid"'],
    });
  });

  test("reports an invalid grid with the art build's own errors, every one", async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 2 1\nanim idle 1 1\n\nk?\n\nkk\n');

    expect(await previewSprite(artDir, 'bad')).toEqual({
      ok: false,
      errors: ['bad.grid:4: "?" is not in the palette', 'bad.grid:2: has 2 frames, anims need 1'],
    });
  });
});
