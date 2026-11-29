# Palette shortlist (issue #42)

PROTOTYPE branch. Nothing here goes to `main`. The pick, and the repair crate's reserved accent, is [issue #47](https://github.com/JimmySting/jungle-cruise-runner/issues/47).

Five free Lospec palettes of about 32 colours. Open [`../palette-shortlist.PROTOTYPE.html`](../palette-shortlist.PROTOTYPE.html) in a browser (directly from disk, or via `pnpm dev`) to see each one as swatches and as a sample scene at the native 180 px width: the _Probably Fine_ (the stand-in `art/launch.grid` sprite), three water bands with ripple marks, winding banks with overhanging foliage, and a floating repair crate. The page draws everything on canvas at load time from [`palettes.js`](palettes.js), so no image files are committed, not even here. The page also checks that every role colour is in the palette and that every pixel it draws is a palette colour.

## The shortlist

| Palette                                                          | Author                       | Colours | Licence                       |
| ---------------------------------------------------------------- | ---------------------------- | ------- | ----------------------------- |
| [Endesga 32](https://lospec.com/palette-list/endesga-32)         | ENDESGA                      | 32      | None stated (see notes below) |
| [DawnBringer 32](https://lospec.com/palette-list/dawnbringer-32) | DawnBringer                  | 32      | None stated                   |
| [Zughy 32](https://lospec.com/palette-list/zughy-32)             | Zughy                        | 32      | None stated                   |
| [Jehkoba32](https://lospec.com/palette-list/jehkoba32)           | Jehkoba                      | 32      | None stated                   |
| [Lospec500](https://lospec.com/palette-list/lospec500)           | Lospec Discord collaboration | 42      | None stated                   |

Colours were taken verbatim from each palette's Lospec JSON (`https://lospec.com/palette-list/<slug>.json`) on 2026-11-29.

### Licence notes

- **No Lospec palette page states a licence**, and Lospec has no site-wide licence for palettes. Its terms cover use of the site, not the palettes. None of the five authors' pages on Lospec attach terms or restrictions either.
- Palettes on Lospec are shared for anyone to use. The community norm is that crediting the author is welcome but not required. A list of colour values is also widely held to be too thin to copyright, but that is not settled law, and this is not legal advice.
- **Recommendation for #47:** whichever palette is picked, credit its author and Lospec link in `art/palette.txt` (as the stand-in already does for Endesga 32) and in the game's credits. If the game is ever sold, a one-line confirmation from the author is cheap insurance. Lospec500 has fifteen-plus named contributors, so it is the hardest to confirm with "the author".

## Required colours, per palette

Each palette has every required role. The hex values are the hand pick shown in the scenes; the page re-checks that each is in the palette and that the greens, blues and reds are distinct colours. A ✓ means "picked and present": whether DawnBringer's pinkish `d95763` reads as a red, or its lemon `fbf236` as brass, is for the eye, in the scenes.

| Role            | Endesga 32                 | DawnBringer 32             | Zughy 32                   | Jehkoba32                  | Lospec500                  |
| --------------- | -------------------------- | -------------------------- | -------------------------- | -------------------------- | -------------------------- |
| Cream           | `ead4aa`                   | `eec39a`                   | `f4cca1`                   | `f0edd8`                   | `f7f3b7`                   |
| Red             | `e43b44`                   | `d95763`                   | `e6482e`                   | `d9214f`                   | `ec273f`                   |
| Red 2 (dark)    | `a22633`                   | `ac3232`                   | `a93b3b`                   | `993649`                   | `ac2847`                   |
| Brass / yellow  | `feae34`                   | `fbf236`                   | `f4b41b`                   | `f7c93e`                   | `f3a833`                   |
| Greens (3)      | `63c74d` `3e8948` `265c42` | `99e550` `6abe30` `4b692f` | `b6d53c` `71aa34` `397b44` | `67b31b` `119955` `17735f` | `9de64e` `5ab552` `26854c` |
| Water blues (3) | `2ce8f5` `0099db` `124e89` | `5fcde4` `639bff` `306082` | `8aebf1` `28ccdf` `3978a8` | `0bafe6` `2469b3` `1c284d` | `36c5f4` `3388de` `3859b3` |
| Dark outline    | `181425`                   | `222034`                   | `302c2e`                   | `00021c`                   | `10121c`                   |
| All present     | ✓                          | ✓                          | ✓                          | ✓                          | ✓                          |

Spare greens and blues beyond three: Endesga 32 has a fourth dark teal-green (`193c3e`) and a pale blue-grey (`c0cbdc`). DawnBringer 32 has `37946e`, `8f974a` and a pale `cbdbfc`. Zughy 32 has `3c5956`, `dff6f5` and `394778`. Jehkoba32 has five greens/teals and nine blues. Lospec500 has six greens and five blues.

## Repair crate accent candidates

The accent must be a colour that no hazard or gag obstacle will need, and that is not already doing a job above. So the candidates avoid yellow (the rubber duck), greys and mauves (the hippo), greens (crocodiles, jungle), black and white (the piano) and the water blues. The first candidate is what the crate wears in each palette's sample scene; the page shows both on the crate.

| Palette        | First choice                                                           | Second choice                                      |
| -------------- | ---------------------------------------------------------------------- | -------------------------------------------------- |
| Endesga 32     | `b55088` magenta, unique on the river                                  | `ff0044` hot pink-red, loud but near the hull reds |
| DawnBringer 32 | `d77bba` orchid, the only pink                                         | `5b6ee1` periwinkle, can blur against the water    |
| Zughy 32       | `cd6093` rose, unique hue                                              | `ffaeb6` pale pink, may wash out next to the cream |
| Jehkoba32      | `d94c87` pink-magenta                                                  | `47cca9` mint, risks reading as a water plant      |
| Lospec500      | `cc99ff` lavender, saturated, unlike the grey-mauves a hippo would use | `6dead6` aqua-mint, close to the water blues       |

Pink and magenta stand out in all five: nothing else in a jungle river scene is that colour.

## What stands out

- **Endesga 32**: the stand-in, so the launch grid already fits it. Saturated, high-contrast water; deep jungle greens. The safe default.
- **DawnBringer 32**: the oldest and most general. Olive, slightly drab greens and cool violet-leaning water give a muted, storybook feel. The weakest browns for wood after Jehkoba32.
- **Zughy 32**: warm and gentle, with bright turquoise water and yellow-green foliage. Reads most "sunny 1950s adventure" of the five. Lots of warm greys for a hippo or rocks.
- **Jehkoba32**: the most vivid water. It has few true browns (only `b36159` and the oranges), so the deck and crate planks lean pink and the dark wood is a plum (`732866`). Wooden things (the launch, the crate, docks, the piano) will look pinkish.
- **Lospec500**: 42 colours, at the top of "about 32". The most greens, browns and creams, and spare pinks and lavenders, one of which can be the accent (the accent is then off-limits to every zone, Night included). The extra colours make the one-character-per-colour map longer (42 characters to remember).

## Considered and dropped

| Palette                                                      | Why not                                                                                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Resurrect 32](https://lospec.com/palette-list/resurrect-32) | Only two true greens (`1ebc73`, `91db69`); the rest are teal or mint.                                                              |
| [Pear36](https://lospec.com/palette-list/pear36)             | Passes loosely, but no browns at all (wood, mud), its only cream is an off-white (`ffffeb`), and 36 colours.                       |
| [CC-29](https://lospec.com/palette-list/cc-29)               | Only one red (`b45252`), and a muted one.                                                                                          |
| [Nanner 32](https://lospec.com/palette-list/nanner-32)       | Pastel throughout: no saturated red, and the darkest colour is a mid plum (`421e42`).                                              |
| [Apollo](https://lospec.com/palette-list/apollo)             | 46 colours, well past "about 32", with many near-duplicate darks.                                                                  |
| [Rosy 42](https://lospec.com/palette-list/rosy-42)           | Passes, but spends eight slots on magentas and plums the river doesn't need; Lospec500 covers the 42-colour slot with more greens. |
| Fantasy 24, Vinik24, Steam Lords                             | Too few colours (24, 24 and 16).                                                                                                   |
