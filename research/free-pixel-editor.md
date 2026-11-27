# Research: free pixel editors and cleanup tools for AI-generated game art

Ticket: #13. Map: #1. Researched 2026-11-27.

**Question:** Which free pixel editors (Pixelorama, LibreSprite, others) and grid-snapping or palette tools have indie and hobby developers actually used to clean up AI-generated pixel art? For each, this covers indexed-palette support, sprite-sheet plus JSON atlas export that Phaser 4 can load, CLI or batch support, license, and known pain points.

Constraints from [CONTEXT.md § Art direction](https://github.com/JimmySting/jungle-cruise-runner/blob/main/CONTEXT.md#art-direction): $0 budget, so paid Aseprite is out. Native width 180 px, 16 px tiles, one locked palette of about 32 Lospec colours, and hand cleanup of every asset.

This file gathers facts only. The tool choice comes later. Each claim cites its source. Anything not verified is marked **(unverified)**.

## TL;DR

1. **First-hand accounts are thin.** No devlog, postmortem or jam write-up was found that names Pixelorama, LibreSprite, GrafX2 or Piskel as the editor used to clean up AI sprites for a shipped game. The accounts that do exist (dev.to posts, an Aseprite forum thread, Hacker News comments) describe the *problems*: fake pixel grids, blurry edges, huge palettes, frames that don't match. They name either Aseprite or the author's own script. Pixelorama gets recommended for this job by vendor and SEO guides, not by people reporting their own use.
2. **Pixelorama** (MIT, v1.2.4, 2026-11-03) is the most active free editor:
   - It has had a real **indexed mode** since late 2024.
   - It imports `.gpl`, `.pal` and image palettes, and can import and export `.aseprite` files.
   - Its CLI can export a project as a grid **sprite sheet**.
   - Its `--json` flag writes Pixelorama's own project data, **not** a TexturePacker or Aseprite atlas. Phaser 4 can still load its grid sheets with `load.spritesheet` (frame width and height), but tag-based animation import needs a separate packer or a converter script.
3. **LibreSprite** (GPL-2.0, v1.3, 2026-10-02) is a fork of Aseprite from 2016. It keeps Aseprite's CLI: `--batch`, `--sheet`, `--data` with `json-hash`/`json-array`, `--list-tags`, `--palette`, trim and padding. That makes it the only free GUI editor here with an Aseprite-style **JSON atlas** from the command line. The downsides: it is missing about ten years of Aseprite fixes, flattens layer groups when loading `.ase` files, and has open indexed-mode and palette bugs.
4. **Aseprite compiled from source** is free and allowed for **personal** use. Its FAQ says art made with a compiled build may be used commercially. The EULA bans giving the build to anyone else. You build it yourself (CMake, Ninja, Skia, Xcode on macOS), and you get Aseprite's full indexed mode and the sprite-sheet/JSON CLI that Phaser's `load.aseprite` was written for.
5. **Other editors:**
   - **GrafX2** (GPL-2.0): a native 256-colour indexed painter with Lua scripting. No sprite-sheet or JSON atlas export was found.
   - **Piskel** (Apache-2.0, browser-based): its "PixiJS Movie" export writes a PNG plus a TexturePacker-style JSON hash, which Phaser's JSON-hash parser reads. It has **no indexed mode** (open requests closed without it), and its last tagged release was in 2018.
6. **Grid-snap and palette tools** (all MIT, all scriptable):
   - **Sprite Fusion Pixel Snapper** (Rust CLI, batch over a directory, WASM) and **unfake.js** (WASM plus a native CLI) both accept a **fixed palette**, so you can pass the locked Lospec palette.
   - **proper-pixel-art** quantizes to *N* colours only. Its config has no key for a user-supplied palette, which corrects a claim in `research/ai-pixel-art.md`.
   - **Phaser's own "Tidy Pixel Art"** tool exists, but its license, price and output format weren't on its page.
7. **Atlas packing is a separate free step if the editor can't do it.** free-tex-packer (MIT) has `Phaser3`, `PhaserHash` and `PhaserArray` exporters and a Node CLI. Its CLI runs a `.ftpp` project file made in the desktop app.

## 1. Pixel editors

### Pixelorama (Orama Interactive)
- **License and status:** MIT. Built in Godot (4.7.1 per the README). Builds for desktop, web, Steam, itch.io and Flathub. Latest release v1.2.4 (2026-11-03). Sources: https://github.com/Orama-Interactive/Pixelorama, https://github.com/Orama-Interactive/Pixelorama/releases
- **Indexed palette:**
  - "Implement indexed mode" was closed 2024-11-20. Source: https://github.com/Orama-Interactive/Pixelorama/issues/1136
  - The `ImageExtended` class explains that in indexed mode each pixel references a palette colour and updates "automatically" when the palette changes. Up to 255 indices; index 0 is transparent. Source: https://github.com/Orama-Interactive/Pixelorama/blob/master/src/Classes/ImageExtended.gd
  - There is also a Palettize image effect: `src/UI/Dialogs/ImageEffects/PalettizeDialog.gd` in the same repo.
- **Palette import:** Pixelorama `.json`, GIMP `.gpl`, `.pal`, and image palettes (png, jpg and others). Lospec offers `.gpl` and `.pal` downloads **(unverified for every palette)**. Palette export to `.json`, JASC `.pal` and `.gpl` was added in PR #1513. Sources: https://github.com/Orama-Interactive/Pixelorama-Docs/blob/master/docs/user_manual/palettes.md, https://github.com/Orama-Interactive/Pixelorama/pull/1513
- **Sprite-sheet export:** the GUI exports a spritesheet with a chosen number of rows and columns. Spritesheets can also be imported. Source: https://github.com/Orama-Interactive/Pixelorama-Docs/blob/master/docs/user_manual/save_and_export.md
- **JSON:** the export option `export_json` writes `JSON.stringify(project.serialize())` to `<project>.json`. That is Pixelorama's project data, **not** a TexturePacker hash or array and **not** Aseprite sheet JSON. Source: https://github.com/Orama-Interactive/Pixelorama/blob/master/src/Autoload/Export.gd (around lines 587–596)
  - Phaser fit: a uniform grid sheet loads with `this.load.spritesheet(key, url, { frameWidth, frameHeight })` and needs no JSON. To use the `atlas` or `aseprite` loaders you would need a converter script or a packer (section 3).
- **Aseprite interop:** imports `.aseprite` files (PR #1205, merged 2025-03-26) and exports them (PR #1603, merged 2026-09-05). Exporting to `.aseprite` doesn't help with Phaser, because `load.aseprite` reads the PNG and JSON export, not the `.aseprite` file itself.
- **CLI:** `Pixelorama [SYSTEM OPTIONS] -- [USER OPTIONS] [FILES]`
  - User options: `--export/-e`, `--spritesheet/-s`, `--output/-o`, `--scale`, `--frames/-f`, `--direction/-d`, `--json` and `--split-layers`.
  - System options: `--headless` and `--quit`. Desktop only.
  - Source: https://github.com/Orama-Interactive/Pixelorama-Docs/blob/master/docs/user_manual/cli.md
- **Known pain points:**
  - **Indexed files were damaged between versions:** files saved in indexed mode in 1.1.8 opened "crushed to just 2 or 3 colors" in 1.1.9. The issue is now closed. https://github.com/Orama-Interactive/Pixelorama/issues/1491
  - **CLI export bugs:** v1.2.4 fixed CLI export with `-o/--output` "silently failing", and v1.2.1 fixed GIF and APNG CLI export. Layer FX aren't applied in CLI export (#1679, open). Split-layer export with group layers is broken (#1102, open). Spritesheet export settings weren't being saved (#1503, closed).
  - **Performance:** slow on large canvases with the grid on (#415, open). This shouldn't matter at 16–32 px sprites **(unverified)**.
  - **Maturity:** user reviews call it less mature than Aseprite. These are anecdotal AlternativeTo comments, https://alternativeto.net/software/aseprite/
- **AI-cleanup use:** recommended as the free cleanup editor in guides such as https://www.sprite-ai.art/blog/aseprite-alternatives and https://gamedevaihub.com/best-ai-pixel-art-generators-for-2d-indie-games/. Both sites sell or promote AI tools. No first-hand devlog was found **(unverified that anyone shipped this way)**.

### LibreSprite
- **License and status:** GPL-2.0. Forked "on the last commit covered by the GPL version 2 license", before Aseprite went proprietary on 2016-08-26. Latest release v1.3 (2026-10-02), with recent commits (pushed 2026-11-21). Source: https://github.com/LibreSprite/LibreSprite, https://github.com/LibreSprite/LibreSprite/releases/tag/v1.3
- **Indexed palette:** has Aseprite's original colour modes, including the `ChangePixelFormat` command (`src/app/commands/cmd_change_pixel_format.cpp`), and a `--palette <filename>` CLI option. Recent open bugs:
  - "Indexed color limits/weird palette creation" (#703, 2026-11-07, on v1.3).
  - "Background is transparent in indexed mode despite no transparent colour" (#681).
  - "Exporting sprite sheet — libpng: Wrote palette index exceeding num_palette" (#353, open since 2022).
  - Sources: https://github.com/LibreSprite/LibreSprite/issues/703, /681, /353
- **Sprite sheet, JSON and CLI:** `src/app/app_options.cpp` defines:
  - `--batch`, `--sheet <png>`, `--data <json>`, `--format (json-hash, json-array)`
  - `--sheet-type horizontal|vertical|rows|columns|packed`
  - `--split-layers`, `--frame-tag`, `--frame-range`, `--ignore-empty`
  - border, shape and inner padding; `--trim`, `--list-tags` (which puts frame tags in the JSON), `--palette`, `--script` and `--scale`
  - Source: https://github.com/LibreSprite/LibreSprite/blob/master/src/app/app_options.cpp

  These are the same flag names Aseprite documents (https://www.aseprite.org/docs/cli/). Whether LibreSprite's JSON loads straight into Phaser 4's `load.aseprite` and `createFromAseprite` without changes was **not tested (unverified)**. Its `json-hash` and `json-array` output should be readable by `load.atlas`, which expects TexturePacker-style `frames` **(unverified)**.
- **Known pain points:**
  - **Old `.ase` support:** v1.3 "Flatten layer groups when loading .ase files" (PR #661). Newer `.aseprite` features are not supported **(unverified beyond groups)**.
  - **Maintenance:** Hacker News commenters (around early 2026) said it "looks pretty dead" and misses "two major versions worth of bugfixes". One noted about 30 commits in a year against Aseprite's 10,000+. Others reported a macOS "crashed on boot" and "Weird mouse acceleration". One long-time user said it has been "the only editor I can use for over a decade". One commenter suggested starting "with an ai sprite and fix it via LibreSprite". Source: https://news.ycombinator.com/item?id=47272799
  - **Reviews:** split. One AlternativeTo reviewer: "outdated and bad". Source: https://alternativeto.net/software/libresprite/

### Aseprite compiled from source
- **EULA:**
  - §2(g): "You may only compile and modify the source code of the SOFTWARE PRODUCT" for your own personal purposes or to propose a contribution.
  - §2(b): "You may not distribute copies of the SOFTWARE PRODUCT to third parties."
  - Source: https://github.com/aseprite/aseprite/blob/main/EULA.txt
- **FAQ:** you can "download its source code, compile it, and use it for your personal purposes". It also says "Even with compiled versions of Aseprite you can create art for your personal/commercial purposes", and "From August 2016 you cannot redistribute compiled versions of Aseprite." Source: https://www.aseprite.org/faq/
- **Practical upshot:** compiling it yourself costs $0 and the art you make is yours to use in the game. You can't share the binary with anyone else, such as a collaborator or CI. This is a reading of the FAQ, not legal advice.
- **Build:** latest release v1.3.18.6 (2026-09-22). Needs CMake, Ninja and Aseprite's Skia fork (pre-built packages available). On macOS it needs Xcode 16.3 and the macOS 15.4 SDK. A `build.sh` helper is included. Source: https://github.com/aseprite/aseprite/blob/main/INSTALL.md
- **Indexed palette:** full indexed colour mode (up to 256 colours; editing a palette entry recolours the sprite). Source: https://www.aseprite.org/docs/color-mode/
- **CLI and JSON:** `-b/--batch`, `--sheet`, `--data`, `--format json-hash|json-array`, `--sheet-type ... packed`, `--list-tags` (tags in JSON `meta.frameTags`), `--palette` and `--color-mode indexed`. Source: https://www.aseprite.org/docs/cli/
- **Phaser fit:** Phaser's `load.aseprite` docs give the exact Aseprite export settings:
  - Packed layout, trim, padding ≥ 1, "Tags" checked, item filename `{frame}`.
  - "Hash or Array, Phaser doesn't mind." Tested with Aseprite 1.2.25.
  - Source: https://github.com/phaserjs/phaser/blob/master/src/loader/filetypes/AsepriteFile.js (Phaser v4.2.1, 2026-07-09)

### GrafX2
- **License and status:** GPL-2.0 ("version 2 of the License", per `doc/README.txt`). GitLab's licence detector says AGPL-1.0, but the repo's `LICENSE` file is the GPL v2 text. Latest build listed is 2.9.3279 (2026-11-12). Sources: https://gitlab.com/GrafX2/grafX2 (LICENSE, doc/README.txt), https://grafx2.gitlab.io/grafx2/
- **Indexed palette:** "The Ultimate 256-color bitmap paint program". Indexed is how it works, not an optional mode. Lua scripting since 2.2 (2010). Source: doc/README.txt in the repo above.
- **Sprite sheet and JSON:** no sprite-sheet or JSON atlas export was found in the pages read **(unverified)**. You would need a Lua script or an external packer.
- **Pain points:** its UI comes from Deluxe Paint and is unlike modern editors **(unverified, common description)**. No AI-cleanup accounts found.

### Piskel
- **License and status:** Apache-2.0, in the browser with offline desktop builds. Last tagged release v0.15.0 (2018-11-25). The repo is still being committed to (TypeScript port, pushed 2026-11-25). Sources: https://github.com/piskelapp/piskel, https://github.com/piskelapp/piskel/releases
- **Sprite sheet and JSON:** PNG export has a "PixiJS Movie export" that downloads a zip, described as "Spritesheet with JSON metadata". The code writes `frames{ name+i+".png": {frame, rotated, trimmed, spriteSourceSize, sourceSize} }` plus `meta{image, format, size}`. That is the TexturePacker JSON-hash shape Phaser's `JSONHash` parser reads ("frames property containing an object of Frames"). It has no animation tags. Sources: https://github.com/piskelapp/piskel/blob/master/src/js/controller/settings/exportimage/PngExportController.ts, https://github.com/phaserjs/phaser/blob/master/src/textures/parsers/JSONHash.js
- **Indexed palette:** none.
  - "Exported PNG files lose palette information": export is true-colour (#1070).
  - "Editing a palette color clones palette, does not change colors in image" (#497).
  - Both were closed in 2026-04 without the feature shipping in a release **(unverified that it was not added)**.
  - Sources: https://github.com/piskelapp/piskel/issues/1070, /497
- **CLI:** none found **(unverified)**.

## 2. Grid-snap and palette tools for AI output

| Tool | License | Fixed palette input | Batch / CLI | Notes |
|---|---|---|---|---|
| Sprite Fusion Pixel Snapper | MIT | Yes: `--palette "hex,hex,..."` | Rust CLI. A directory input processes a whole batch. WASM `process_image(bytes, k, pixelSize, paletteHex)` | `--pixel-size` overrides auto-detect. Also a web app, https://www.spritefusion.com/pixel-snapper |
| unfake.js | MIT | Yes ("fixed custom palettes", reserved chroma colour) | Native CLI `unfake detect / snap / downscale / quantize` with a JSON pipeline manifest. Browser tool. ComfyUI node | Rust/WASM core. Downscale methods include dominant, median, mode, mean and qvote |
| proper-pixel-art (`ppa`) | MIT | **No.** `palette` method only takes `num_colors` (1–256) and a quantize method | `ppa <input> -o <out>`. YAML `--config`. GIF and MP4 with one shared grid and palette across frames | PyAV bundles GPL FFmpeg (matters only if redistributing) |
| Phaser "Tidy Pixel Art" | not stated | Snaps to "a tighter palette" (no Lospec input mentioned) | Several windows for parallel jobs. No CLI mentioned | Part of Phaser's editor tools. Saves to the editor's virtual file system |

Sources: https://github.com/Hugo-Dz/spritefusion-pixel-snapper, https://github.com/jenissimo/unfake.js, https://github.com/KennethJAllen/proper-pixel-art (README and `config.example.yaml`), https://phaser.io/tools/tidy-pixel-art

**Correction to `research/ai-pixel-art.md`:** that file says proper-pixel-art's `palette` method "maps to a fixed palette". The current README and example config show it quantizes to a *count* of colours it picks itself. To force the locked Lospec palette, use Pixel Snapper `--palette`, unfake's fixed palette, or an editor's indexed-mode conversion afterwards.

## 3. Getting a Phaser 4 atlas without Aseprite

Phaser v4.2.1 has these loaders: `SpriteSheetFile` (uniform grid, no JSON), `AtlasJSONFile` (TexturePacker hash or array), `MultiAtlasFile`, and `AsepriteFile` (PNG plus Aseprite JSON with `frameTags`, used by `anims.createFromAseprite`). Source: https://github.com/phaserjs/phaser/tree/master/src/loader/filetypes

Routes for each editor:
- **Pixelorama or GrafX2 grid PNG:** use `load.spritesheet`. Animations are defined in code.
- **Piskel:** its PixiJS export works with `load.atlas`, without tags.
- **LibreSprite CLI:** `--sheet` + `--data` + `--list-tags` gives Aseprite-style JSON (Phaser compatibility **unverified**).
- **Compiled Aseprite:** `load.aseprite`, as documented by Phaser.
- **free-tex-packer** (MIT, desktop, web and CLI): packs loose PNG frames from any editor. Exporters include `Phaser3`, `PhaserHash` and `PhaserArray`. `free-tex-packer-cli --project x.ftpp --output dir` needs a project file saved from the desktop app, and custom exporters aren't supported in the CLI. `free-tex-packer-core` is the Node API. Sources: https://github.com/odrick/free-tex-packer-core, https://github.com/odrick/free-tex-packer-cli

## 4. First-hand accounts of AI-art cleanup

Few exist. None of the ones found used a free editor named in this ticket.

- **Eugeniy Smirnov, "How to tame your AI pixel art"** (dev.to, 2025-07-30, edited 2025-08-09). The author of unfake.js. Raw AI output has no true grid; naive nearest-neighbour downscaling gave "muddy" results; messy or painterly outputs still needed hand-editing in a pixel editor (no editor named). The tool "won't replace pixel artists". https://dev.to/jenissimo/how-to-tame-your-ai-pixel-art-3pk5
- **Alan West, AI sprite sheets for a game-jam knight** (dev.to, "Apr 28", year not shown). Manual cleanup in **Aseprite** took hours per character, so the author wrote a PIL/NumPy pipeline for background removal, frame normalisation and sheet assembly. Problems: inconsistent frame sizes, no real transparency, frames that "look like different characters", and threshold background removal failing on light-coloured characters. https://dev.to/alanwest/how-to-stop-getting-garbage-sprite-sheets-from-ai-image-generators-3pli
- **Aseprite community, "Help using AI and Aseprite"** (2025-12-30). A new dev planning to generate sprites with Gemini and clean them in Aseprite. A reply notes AI art often has the wrong resolution and "the pixels end up looking blurry". Another objects to AI on ethical grounds. https://community.aseprite.org/t/help-using-ai-and-aseprite/27890
- **Hacker News, vunderba** (Show HN: Isometric SF, about 2026-11). Palette reduction and grid alignment are "the minimum". At the scale of tens of thousands of tiles it "still requires a lot of manual intervention". https://news.ycombinator.com/item?id=50488244
- **itch.io, Cuong Tran, "A simple 1x check for AI pixel art"** (2026). A hand-cleanup checklist: view at 1× on light and dark backgrounds, lock a small shared palette, even out outline width, onion-skin so feet stay on one pivot. No editor named, though the author offers a layered `.aseprite` file. https://itch.io/t/7429405/a-simple-1x-check-for-ai-pixel-art-and-a-free-cleanup-of-one-sprite
- **r/aigamedev, "Using AI to generate sprite sheets and clean them up"**: cited second-hand by an affiliate-linked blog (https://vibegame.uk/exp/using-ai-to-generate-sprite-sheets/). Reddit couldn't be fetched, so the tools named in the thread are **unverified**. https://www.reddit.com/r/aigamedev/comments/1nckh1v/using_ai_to_generate_sprite_sheets_and_clean_them/

## Open gaps

- No first-hand shipped-game or jam account using Pixelorama, LibreSprite, GrafX2 or Piskel on AI art was found. Reddit (r/aigamedev, r/PixelArt) couldn't be fetched and may have some.
- Not tested: whether LibreSprite's `--data` JSON loads in Phaser 4 `load.aseprite` and `createFromAseprite`, and whether Pixelorama's CLI spritesheet output has any padding or offset quirks.
- Whether Pixelorama's Palettize effect or its indexed-mode conversion maps an imported image exactly to the locked palette with no dithering. Not tested.
- Phaser "Tidy Pixel Art" licence, price and output format.
- How long a self-compiled Aseprite build takes on the dev machine, and whether pre-built Skia matches the current Xcode.
- A short prototype could settle these: snap one AI sprite with Pixel Snapper `--palette`, clean it in Pixelorama and LibreSprite, export, and load each in a Phaser 4 scene.
