# Font shortlist (issue #44)

PROTOTYPE branch. Nothing here goes to `main`. The pick, and committing the picked font with its licence, is [issue #50](https://github.com/JimmySting/jungle-cruise-runner/issues/50).

Four free pixel bitmap fonts with mixed case, digits and all 95 printable ASCII characters at 7 px cap height. Each one was converted to a Phaser bitmap font (PNG + BMFont XML) and drawn by Phaser 4 `BitmapText` at the game's native 180 px width. The renders below come straight from that.

## The shortlist

| Font             | Licence                                                        | Source                                                                                                               | Cap / x-height / descender | Line height | Spacing              | Digit advance |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------- | ----------- | -------------------- | ------------- |
| Pixel Operator 8 | CC0 1.0 ([LICENSE.txt](fonts/pixel-operator-8/LICENSE.txt))    | [fontlibrary.org/font/pixel-operator](https://fontlibrary.org/en/font/pixel-operator)                                | 7 / 5 / 1 px               | 9 px        | proportional, 4–9 px | 7 px          |
| monogram         | CC0 1.0, unconfirmed (see note)                                | [datagoblin.itch.io/monogram](https://datagoblin.itch.io/monogram), [GitLab](https://gitlab.com/datagoblin/monogram) | 7 / 5 / 2 px               | 10 px       | monospace, 6 px      | 6 px          |
| Galmuri7         | OFL 1.1 ([OFL.md](fonts/galmuri7/OFL.md))                      | [github.com/quiple/galmuri](https://github.com/quiple/galmuri) (npm `galmuri` 2.40.3)                                | 7 / 5 / 1 px               | 9 px        | proportional, 2–7 px | 5 px          |
| Dogica Pixel     | OFL 1.1, Reserved Font Name ([OFL.txt](fonts/mocci-7/OFL.txt)) | [fontlibrary.org/font/dogica](https://fontlibrary.org/en/font/dogica), [itch.io](https://rmocci.itch.io/dogica)      | 7 / 6 / 1 px               | 9 px        | proportional, 3–9 px | 7 px          |

Advances include the font's own 1 px letter gap. The full numbers for each font are in `fonts/<name>/<name>.metrics.json`.

### Licence notes

- **Pixel Operator 8**: CC0 per the bundled `LICENSE.txt` and the font's own name table. Some mirrors label it OFL or GPL; the author's files say CC0.
- **monogram**: the author's readme and itch.io page say "CC0". The GitLab repo's `LICENSE` file is MIT, and it appears to cover the build scripts in the repo. Treat it as conditional: if it's picked, #50 should get the author to confirm CC0 for the font files (or find a CC0 text from them) before committing it, since only a readme line is bundled here.
- **Galmuri7**: OFL 1.1 with no Reserved Font Name, so a converted bitmap can keep the name.
- **Dogica Pixel**: OFL 1.1 with Reserved Font Name "Dogica Pixel". The OFL FAQ treats converting a font to another format as making a Modified Version. So the conversion here is named `mocci-7` (after the designer, not the reserved name), and the licence ships beside it. If it's picked, #50 keeps a non-reserved name unless the author agrees in writing.

## Renders

Each panel, top to bottom:

1. HUD over the planned 26 px banks (lifebuoy pips on the left, `1240 m` on the right).
2. HUD over the 16 px minimum banks.
3. Bank signs in capitals.
4. A sample incident report, wrapped to the card.
5. All 95 printable ASCII characters.

Red lines mark where the water starts. The colours are placeholders, because the palette isn't picked yet ([#42](https://github.com/JimmySting/jungle-cruise-runner/issues/42)). Native-size files are in `renders/<name>-1x.png`.

| Pixel Operator 8                     | monogram                     | Galmuri7                     | Dogica Pixel                |
| ------------------------------------ | ---------------------------- | ---------------------------- | --------------------------- |
| ![](renders/pixel-operator-8-1x.png) | ![](renders/monogram-1x.png) | ![](renders/galmuri7-1x.png) | ![](renders/mocci-7-1x.png) |
| ![](renders/pixel-operator-8-4x.png) | ![](renders/monogram-4x.png) | ![](renders/galmuri7-4x.png) | ![](renders/mocci-7-4x.png) |

### What stands out

- **Pixel Operator 8**: clean and conventional. Reads like a classic 8-bit UI font. Its `&` looks a lot like `S` at 1x.
- **monogram**: monospace, with the deepest descenders (2 px) and the tallest line (10 px), so the incident report runs longest: 16 wrapped lines, against 15 for Pixel Operator 8 and 11 for Galmuri7. Charming, slightly "terminal".
- **Galmuri7**: the narrowest, so it fits the most text on a line (the report wraps to 11 lines, the fewest). Its HUD text is also the narrowest. Its digits are 4 px wide, so they are more cramped.
- **Dogica Pixel**: looks almost the same as Pixel Operator 8 in width. Its lowercase `l` has a foot, which makes "Vessel" read oddly at 1x. Its x-height is 6 px, so lowercase looks nearly as big as capitals. It has the extra rename duty noted above.

## HUD finding: `1240 m` does not fit a bank at 7 px

The spec puts the distance on the right bank. Banks are 26 px as planned (180 − 128 water, split in two), and 16 px at minimum. Widths in px, measured by Phaser:

| Text      | Pixel Operator 8 | monogram | Galmuri7 | Dogica Pixel |
| --------- | ---------------- | -------- | -------- | ------------ |
| `1240 m`  | 41               | 36       | 28       | 41           |
| `1240m`   | 37               | 30       | 25       | 37           |
| `1240`    | 28               | 24       | 19       | 28           |
| `99999 m` | 48               | 42       | 34       | 48           |

- On a 26 px bank, only Galmuri7's `1240m` or `1240` fits, and only up to 4 digits.
- On a 16 px bank, no candidate fits even 4 digits.
- For the distance to stay on the bank at every distance, the HUD needs smaller digits than the body font, either a 3×5 digit set (4 px advance: `1240m` ≈ 20 px) or a stacked layout. Another option is to accept the HUD spilling onto the water edge. This is a game-flow/HUD decision, not part of the font pick. It's flagged here so #50 and the HUD work can take it into account.

## Considered and rejected

- **Kenney Mini, Kenney Pixel** (CC0, [kenney.nl/assets/kenney-fonts](https://kenney.nl/assets/kenney-fonts)): the lowercase slots are copies of the capitals, so there is no mixed case.
- **Pixel Operator** (the 16 px design, CC0): 9 px caps and a 14 px line, which is above the 7–8 px target.
- **Galmuri9** (OFL): 9 px caps, too big. Galmuri7 is the same family at the target size.
- **Dogica** (the monospace cut, OFL): 8 px advance for every glyph, so a sentence is too wide for a 180 px screen. Dogica Pixel is the proportional cut.
- **m5x7 / m6x11** (Daniel Linssen): free to use, but not under OFL or CC0.

## Converting to a Phaser bitmap font

`ttf2bmfont.py` turns a pixel TTF into BMFont XML + PNG, the format `this.load.bitmapFont(key, png, xml)` loads. It finds the font's pixel grid from its outline coordinates and samples each glyph at pixel centres, so the output pixels are exactly the designer's. It does no antialiasing or hinting. For a check, its monogram output matches all 95 ASCII glyphs of monogram's official bitmap (`source/bitmap/monogram-bitmap.json`) pixel for pixel. Dogica needs the grid passed in by hand (`100`), because one of its outline points is off-grid.

## Reproduce

Fonts were downloaded from the sources above into a scratch directory outside the repo:

```bash
uv run --with fonttools --with pillow -- python -I prototypes/font-shortlist/ttf2bmfont.py PixelOperator8.ttf OUT pixel-operator-8
uv run --with fonttools --with pillow -- python -I prototypes/font-shortlist/ttf2bmfont.py monogram.ttf OUT monogram
uv run --with fonttools --with pillow -- python -I prototypes/font-shortlist/ttf2bmfont.py Galmuri7.ttf OUT galmuri7
uv run --with fonttools --with pillow -- python -I prototypes/font-shortlist/ttf2bmfont.py dogicapixel.ttf OUT mocci-7 100
```

Then run `pnpm dev`, and open `http://localhost:8080/jungle-cruise-runner/prototypes/font-shortlist.PROTOTYPE.html`. With the dev server running, `node prototypes/font-shortlist/render.js` re-saves `renders/`.
