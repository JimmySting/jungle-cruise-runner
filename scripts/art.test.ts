import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { buildArt } from './art.ts';
import { decodePng, pixelAt } from './test/decode-png.ts';

const REPO_ART = join(import.meta.dirname, '..', 'art');
const TRANSPARENT = '00000000';

let artDir: string;

beforeEach(async () => {
  artDir = await mkdtemp(join(tmpdir(), 'art-'));
  await copyFile(join(REPO_ART, 'palette.txt'), join(artDir, 'palette.txt'));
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

    const { png, atlas } = await buildArt(artDir);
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

    const { png, atlas } = await buildArt(artDir);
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

    const { png, atlas } = await buildArt(artDir);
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

    const { atlas } = await buildArt(artDir);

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

    const first = await buildArt(artDir);
    const second = await buildArt(artDir);

    expect(Buffer.from(second.png).equals(Buffer.from(first.png))).toBe(true);
    expect(JSON.stringify(second.atlas)).toBe(JSON.stringify(first.atlas));
  });

  test('rejects a character that is not in the palette', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 2 1\nanim idle 1 1\n\nk?\n');

    await expect(buildArt(artDir)).rejects.toThrow('bad.grid:4: "?" is not in the palette');
  });

  test('rejects header lines it does not know, such as a hitbox (ADR 0002)', async () => {
    await writeFile(join(artDir, 'bad.grid'), 'size 1 1\nanim idle 1 1\nhitbox 0 0 1 1\n\nk\n');

    await expect(buildArt(artDir)).rejects.toThrow('bad.grid:3: unknown header "hitbox 0 0 1 1"');
  });

  test('accepts one palette colour marked as the repair crate accent', async () => {
    await writeFile(join(artDir, 'palette.txt'), 'k 000000\na cc99ff accent\n');
    await writeFile(join(artDir, 'dot.grid'), 'size 2 1\nanim idle 1 1\n\nka\n');

    const { png, atlas } = await buildArt(artDir);
    const { x, y } = atlas.frames['dot/0']!.frame;

    expect(pixelAt(decodePng(png), x + 1, y)).toBe('cc99ffff');
  });

  test('rejects a second colour marked as the accent', async () => {
    await writeFile(join(artDir, 'palette.txt'), 'a cc99ff accent\nb 6dead6 accent\n');

    await expect(buildArt(artDir)).rejects.toThrow(
      'palette.txt:2: "b" is a second accent; only one colour is the crate accent',
    );
  });

  test('rejects a palette line with an unknown trailing word', async () => {
    await writeFile(join(artDir, 'palette.txt'), 'a cc99ff crate\n');

    await expect(buildArt(artDir)).rejects.toThrow(
      'palette.txt:1: expected "<char> <RRGGBB>" or "<char> <RRGGBB> accent"',
    );
  });

  test('ignores hidden files, such as editor temp copies of a grid', async () => {
    await writeFile(join(artDir, 'flag.grid'), FLAG);
    await writeFile(join(artDir, '.!123!flag.grid'), 'half-written');

    const { atlas } = await buildArt(artDir);

    expect(atlas.animations.map((a) => a.key)).toEqual(['flag/wave']);
  });
});
