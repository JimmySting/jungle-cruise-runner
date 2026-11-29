# Sprite grid reference

`buildArt` in `scripts/art.ts` defines the grid format and every error below; `scripts/art-plugin.ts` runs it in dev and build, and `scripts/preview-art.ts` runs it for `pnpm art:preview`. `art/launch.grid` is the full-size worked example.

## Grid format

One file per sprite or tile, `art/<sprite>.grid`. The file name is the sprite's name.

1. **Header**, in any order:
   - `size <w> <h>`: every frame's width and height in pixels. Required.
   - `anim <name> <frameCount> <frameRate>`: one line per animation, frame rate in frames per second. At least one. Both numbers are positive integers.
2. **Frames**, in animation order: all of the first `anim`'s frames, then the next's. Each frame is `h` rows of exactly `w` characters, one per pixel. A blank line ends a frame.

Lines starting with `#` are comments, allowed anywhere. Leading and trailing spaces on a line are ignored, so rows may be indented. The first header-less line with no spaces is the first frame row.

### Worked example

An 8 × 6 clump of reeds (a nuisance, so part of the water surface) with a two-frame `sway` loop and a one-frame `flat` (illustrative, not a committed sprite):

```text
# Reeds: a clump of green stems growing from the water, swaying.
size 8 6
anim sway 2 3
anim flat 1 1

.g...g..
.g..gg..
.gg.g.g.
..g.g.g.
..ggGgg.
.jjjjjj.

..g...g.
..g..gg.
.gg.g.g.
..g.g.g.
..ggGgg.
.jjjjjj.

........
........
........
.g.g.g..
gggGgggg
.jjjjjj.
```

The build keys frames by position across the whole file and animations by name:

| Key               | Here                                   |
| ----------------- | -------------------------------------- |
| `<sprite>/<n>`    | `reeds/0`, `reeds/1` (sway), `reeds/2` |
| `<sprite>/<anim>` | `reeds/sway`, `reeds/flat`             |

### Gotchas

- **A comment line inside a frame ends it**, the same as a blank line, so the rows after it start a new frame. Put comments between frames only.
- **Every frame is the same size.** A sprite whose animations need different sizes is two sprites, two files.
- **The frame count must match exactly.** The `anim` frame counts add up to the number of frames in the file; a spare or missing frame fails the build.
- **Hitboxes stay out of grids.** They are game logic in the core (ADR 0002); a `hitbox` header fails as `unknown header`.

## Character map

`art/palette.txt` maps one character to each colour of `art/palette.hex` (Lospec500, 42 colours), shared by every grid. `.` is transparent and is not a palette entry. Lowercase is the lighter shade of a family, uppercase the darker. `palette.txt` is the source of truth; this table is a copy of it, so update both together.

| Char | Colour   | Name                       |
| ---- | -------- | -------------------------- |
| `k`  | `10121c` | Outline, darkest           |
| `K`  | `2c1e31` | Near-black                 |
| `r`  | `ec273f` | Red                        |
| `R`  | `ac2847` | Dark red                   |
| `M`  | `6b2643` | Maroon                     |
| `i`  | `ffd1d5` | Palest pink                |
| `p`  | `ffa2ac` | Pink                       |
| `P`  | `fa6e79` | Dark pink                  |
| `o`  | `e98537` | Orange                     |
| `O`  | `de5d3a` | Dark orange                |
| `x`  | `94493a` | Rust                       |
| `y`  | `f3a833` | Yellow                     |
| `Y`  | `dab163` | Brass                      |
| `c`  | `f7f3b7` | Cream                      |
| `C`  | `e8d282` | Dark cream                 |
| `w`  | `ffffff` | White                      |
| `W`  | `f6e8e0` | Off-white                  |
| `t`  | `ce9248` | Tan                        |
| `b`  | `a26d3f` | Brown                      |
| `d`  | `6e4c30` | Dark brown                 |
| `D`  | `4d3533` | Darkest brown              |
| `l`  | `9de64e` | Lime                       |
| `g`  | `5ab552` | Green                      |
| `G`  | `26854c` | Dark green                 |
| `j`  | `006554` | Jungle                     |
| `s`  | `a6cb96` | Sage                       |
| `S`  | `62a477` | Dark sage                  |
| `m`  | `d3eed3` | Mint                       |
| `e`  | `008b8b` | Teal                       |
| `E`  | `1e4044` | Dark teal                  |
| `z`  | `36c5f4` | Azure                      |
| `u`  | `3388de` | Blue                       |
| `U`  | `3859b3` | Dark blue                  |
| `N`  | `3e3b65` | Navy                       |
| `q`  | `6dead6` | Aqua                       |
| `v`  | `8c78a5` | Violet                     |
| `V`  | `5e5b8c` | Dark violet                |
| `h`  | `deceed` | Heather                    |
| `H`  | `b0a7b8` | Dark heather               |
| `f`  | `c878af` | Fuchsia                    |
| `F`  | `9a4d76` | Dark fuchsia               |
| `a`  | `cc99ff` | Lavender: **crate accent** |

## Errors the build enforces

Each error names its file and, where it has one, the line, as `<file>:<line>: <problem>`. The build reports every error it finds in one run, not just the first, and renders nothing until all are fixed. Where they show:

- `pnpm build` fails with the list.
- `pnpm dev` logs them and shows them in the browser's error overlay until a good build reloads the page.
- `pnpm art:preview <sprite>` prints them and exits, leaving the last good previews in place.

### Grids

| Error                                                                        | Cause                                                                   |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `missing "size <w> <h>" header`                                              | No `size` line. Rows are not checked until it exists.                   |
| `missing "anim" header`                                                      | No `anim` line.                                                         |
| `unknown header "<line>"`                                                    | A header line that is not `size` with two values or `anim` with three.  |
| `"<text>" is not a positive integer`                                         | A size, frame count or frame rate of 0, negative or not a whole number. |
| `frame <sprite>/<n> row <r> is <n> wide, expected <w>`                       | A row too short or too long.                                            |
| `frame <sprite>/<n> has <n> rows, expected <h>`                              | A frame too short or too tall (or split by a comment line).             |
| `has <n> frames, anims need <m>`                                             | Frames in the file differ from the sum of the `anim` frame counts.      |
| `"<char>" is not in the palette`                                             | A character missing from `palette.txt`.                                 |
| `"<char>" is the repair crate's reserved accent; only crate.grid may use it` | The accent colour in any grid but `crate.grid`.                         |

### Palette and character map

These only fail when someone edits `palette.hex` or `palette.txt`.

| Error                                                              | Cause                                            |
| ------------------------------------------------------------------ | ------------------------------------------------ |
| `missing`                                                          | `palette.hex` or `palette.txt` is absent.        |
| `expected "<RRGGBB>"`                                              | A `palette.hex` line that is not six hex digits. |
| `duplicate <colour>`                                               | A colour twice in `palette.hex`.                 |
| `expected "<char> <RRGGBB>" or "<char> <RRGGBB> accent"`           | A malformed `palette.txt` line.                  |
| `"." is transparent`                                               | `.` given a colour.                              |
| `duplicate "<char>"`                                               | A character mapped twice.                        |
| `"<char>" <colour> is not in palette.hex`                          | A mapped colour outside the palette.             |
| `"<char>" repeats <colour>, already "<char>"`                      | Two characters for one colour.                   |
| `"<char>" is a second accent; only one colour is the crate accent` | More than one `accent` line.                     |
| `<colour> has no character in palette.txt`                         | A palette colour left unmapped.                  |

### Preview only

`pnpm art:preview <sprite>` also reads the sprite's grid and `water.grid` directly, so it adds:

| Error                                                               | Cause                                              |
| ------------------------------------------------------------------- | -------------------------------------------------- |
| `<sprite>.grid: missing`                                            | No grid by that name.                              |
| `water.grid: missing`                                               | The water tile, the preview's backdrop, is absent. |
| `"<name>" is not a sprite name; pass a grid's name without ".grid"` | The argument included `.grid` or a path.           |
