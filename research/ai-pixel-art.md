# Research: getting quality AI-generated pixel art

Ticket: #3. Map: #1. Researched 2026-11-27.

**Question:** What are the best current ways to get AI-generated pixel art that looks hand-made and stays consistent across a game? That covers sprites (boat, animals, obstacles), tilesets (river, banks), animation frames and palettes, plus the commercial terms on the outputs.

This file gathers facts only. The art-direction decision comes later. Each claim cites the first-party page it came from. Anything not verified is marked **(unverified)**.

## TL;DR

1. **Two kinds of tool exist.** Some are *pixel-art-native*: PixelLab and Retro Diffusion. They produce real low-resolution grids and have tools for sprites, animation, tilesets and palettes. The others are *general image models*, such as OpenAI's GPT Image. These make pixel-art-*looking* images at high resolution, so they need grid-snapping and palette quantization before the output is usable.
2. **Consistency features differ by tool:**
   - PixelLab: style-reference generation, 4- and 8-direction rotation, skeleton or text animation from an existing character, and top-down Wang tilesets.
   - Retro Diffusion: palette locking or conversion, user-trained styles, and animation from one image of your character.
   - GPT Image: multi-image reference edits and multi-turn edits, with no pixel-grid guarantees.
3. **Post-processing is a solved, scriptable step.** Open-source MIT tools like Sprite Fusion Pixel Snapper and proper-pixel-art detect the fake pixel grid, rebuild the image at true resolution and quantize to a fixed palette. Pixel Snapper also has a WASM build. Aseprite's indexed color mode and sprite-sheet export then handle the final cleanup and packing.
4. **Licensing is permissive for a free hobby game:**
   - PixelLab: you own outputs and may use them commercially, but you may not train models on them.
   - Retro Diffusion FAQ: you own outputs, personal and commercial use.
   - OpenAI: assigns its rights in Output to you.
   - US Copyright Office: prompts alone don't make you the author. Human modification and arrangement of the output can be protected.

## 1. Tools and models

### PixelLab (pixel-art-native)
- Generates pixel-art game assets. Its features cover animation (one-click, skeleton-based, and animate-with-text), 4- and 8-direction rotations including isometric, and style-consistent generation and inpainting. The page says its tools "see and understand your original image while making edits". It also covers scenes, textures, tilesets, top-down and side-scroller maps, and UI elements (buttons, health bars). Source: https://www.pixellab.ai/
- Integrations include an Aseprite extension, an HTTP API and an MCP server for coding agents (Claude Code, Cursor and others). There is a free trial with no card required. Source: https://www.pixellab.ai/
- API v2 capabilities, from https://api.pixellab.ai/v2/llms.txt:
  - **Characters:** `create-character-with-4-directions`, `create-character-with-8-directions`, `create-character-v3`, `create-character-pro`, and `rotate` / `generate-8-rotations-*` for existing art.
  - **Objects:** 1-direction and 8-direction objects, plus `expand-rotations`.
  - **Animation:** `animate-with-text-v3`, `estimate-skeleton` with `animate-with-skeleton-v3`, `interpolation-v2`, `edit-animation-v2`, `transfer-outfit-v2` and `vfx`.
  - **Tilesets and maps:** `create-tileset` (top-down Wang tilesets, async), `create-tileset-sidescroller`, `create-tiles-pro`, `create-isometric-tile`, `map-objects` and `create-room`. Tileset import is free.
  - **Style:** `generate-with-style-v2` (Pro).
  - **Billing:** generations spend account credits, and `GET /balance` reports what's left.
- Fit for this game: the boat (top-down, may need several headings), animals and obstacles (objects plus animation), and the river and banks (top-down Wang tileset). Max canvas sizes and per-tier prices were not on the pages read. The pricing page returned a 404 when fetched. **(unverified)**

### Retro Diffusion (pixel-art-native, by Astropulse)
- Web, API and MCP products, from https://www.retrodiffusion.ai/:
  - **Styles:** 84 styles across 8 models, plus "My Styles" for training your own look.
  - **Models:** RD Pro ($0.18 per image, up to 256 px, highest quality), RD Core ($0.10, up to 512 px), RD Lite ($0.05) and RD Mini ($0.06, 16 to 64 px, for sprites and icons).
  - **Other generators:** tilesets from $0.06. Animations from $0.10, most moves $0.14. These output 4 to 16 looping frames with a transparent background and sprite-sheet export, from "one image of your own character, creature or scene".
  - **Palettes:** a Palette Converter (including Lospec palettes) and a Palette Extractor that exports .gpl, .hex and .ase files. Locking a palette keeps images consistent.
  - **Billing:** pay-as-you-go top-ups from $5 that don't expire, $0.50 free balance, and automatic refunds for failed generations. The REST API and MCP server share the website's models and prices.
- There is also a separate local Aseprite extension, listed from $65, with a LITE version from $20. It does smart color reduction, text-guided palette creation and "Palettize", and accepts palette input for ControlNet generation. The extension and the website use different models, so their outputs won't match. Sources: https://astropulse.itch.io/retrodiffusion, https://astropulse.gitbook.io/retro-diffusion/aseprite-extension

### General image models (example: OpenAI GPT Image)
- Current models are `gpt-image-2.5-sunburst` (best for editing precision) and `gpt-image-2.5-flare` (fast everyday generation), with 2.6 variants also listed. Source: https://developers.openai.com/api/docs/guides/image-generation?api=image
- Consistency tools include the `edits` endpoint, which takes several reference images, multi-turn edits through the Responses API, and prompt-guided masks and `markup` layers. The guide says the model "may not follow" the mask's exact shape. Source: same page.
- Transparency: the API reference lists a `background` parameter (`transparent` / `opaque` / `auto`). The reference says gpt-image-2 does not support transparent backgrounds and the 2.5 models do. Source: https://developers.openai.com/api/reference/resources/images/methods/generate
- These models output high-resolution images, not a true pixel grid. Their pixel art needs the post-processing in section 2. Pixel Snapper's README describes the failure modes: pixels "inconsistent in size and position", drifting grid resolution, and no strict palette. Source: https://github.com/Hugo-Dz/spritefusion-pixel-snapper

## 2. Post-processing pipeline

- **Sprite Fusion Pixel Snapper** (MIT, Rust): snaps AI pixel art to a consistent grid and quantizes it to a strict or custom palette, preserving dithering.
  - CLI: `spritefusion-pixel-snapper <in> <out> [COLOR_COUNT=16] --pixel-size N --palette hex,hex,...`
  - Batch mode takes a directory.
  - A WASM build exposes `process_image(bytes, k, pixelSize, paletteHex)` for browser use.
  - Source: https://github.com/Hugo-Dz/spritefusion-pixel-snapper
- **proper-pixel-art** (MIT, Python, `ppa` CLI):
  - **How it works:** finds the fake pixel grid (Canny edge detection, then a Hough transform on lines), estimates the pixel width and checks it against color variance, then quantizes colors. The `dominant` method keeps the original colors and `palette` maps to a fixed palette. It picks one color per cell and rebuilds the image at true resolution.
  - **Animation support:** for GIFs and video it applies one shared grid and palette to every frame, which keeps animation frames consistent.
  - **Options:** `-c` colors, `-s` scale, `-t` transparent, `-w` pixel width.
  - **Limitations:** works best on input already roughly on a grid, and round shapes from low-quality sources are hard. Redistributing a bundled app pulls in a GPL FFmpeg through PyAV.
  - Source: https://github.com/KennethJAllen/proper-pixel-art
- **Aseprite**:
  - **Indexed color mode:** each pixel is a palette index, with up to 256 colors. Editing a palette entry recolors every pixel that uses it, which is useful for one locked game-wide palette. Transparency uses a reserved index, usually 0. Source: https://www.aseprite.org/docs/color-mode/
  - **Sprite sheets:** *File > Import Sprite Sheet* (offset, cell size, padding) and *File > Export Sprite Sheet* (by layer or tag, in horizontal, vertical or matrix layouts) produce texture atlases. Source: https://www.aseprite.org/docs/sprite-sheet/
  - The CLI and JSON export options weren't documented on that page. **(unverified)**
- **Common workflow these sources describe:**
  1. Pick or lock one palette (for example a Lospec palette).
  2. Generate the assets.
  3. Snap them to the grid and quantize to that palette.
  4. Hand-clean in Aseprite.
  5. Export sheets.

  The pixel-native tools fold steps 1 to 3 into generation.

## 3. Consistency across a game: what each lever is

| Need | PixelLab | Retro Diffusion | General model + post |
|---|---|---|---|
| Same palette everywhere | Style reference (`generate-with-style-v2`) | Palette lock or convert, Lospec palettes | Quantize to a fixed palette (Pixel Snapper `--palette`, ppa `palette`) |
| Same character in many poses or frames | Rotations and animation from an existing character | Animation from one image of your character | Multi-image reference edits, with no frame-grid guarantee |
| Matching art style | Style-consistent generation | Trainable "My Styles" | Reference images and prompts |
| Seamless river and bank tiles | Top-down Wang tileset endpoint | Tileset generator | Not provided natively |

## 4. Licensing and commercial terms

- **PixelLab ToS** (updated 2026-10-30): "You own the copyrights to your creations" (§1.3), with commercial and non-commercial use allowed. You may **not** use outputs to train your own models without written permission (§1.2, §3.3). PixelLab says it won't train on user content without notifying users in the UI (§3.4). Source: https://www.pixellab.ai/termsofservice
- **Retro Diffusion**: the site FAQ says "You own your outputs and can use them in personal and commercial projects alike." The full ToS page wasn't found in fetch or search. **(unverified)** Source: https://www.retrodiffusion.ai/
- **OpenAI Terms of Use** (effective 2026-01-01): you "own the Output", and OpenAI assigns you its rights, if any, in Output. Source: https://openai.com/policies/row-terms-of-use/
- **US Copyright Office, Part 2 report** (2025-01-29):
  - With current technology, "prompts alone do not provide sufficient human control" for the user to be the author of the output.
  - Protection can cover human-authored material that is perceptible in an output, or human creative modifications and arrangements of it.
  - The Register reaffirmed this in Senate testimony in May 2026.
  - Practical upshot: raw AI sprites may not be copyrightable, while hand edits and the composed game can be.
  - Sources: https://www.copyright.gov/ai/, https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf, https://copyright.gov/laws/hearings/Testimony-Register-Shira-Perlmutter-May-12-2026-Hearing-Senate-Judiciary-IP-Subcommittee.pdf
- For this project (free, original IP, static site), none of the terms read block use. The one restriction found is PixelLab's ban on training models on its outputs.

## Open gaps

- PixelLab per-tier pricing and max canvas sizes (the pricing page was unreachable). The OpenAPI spec is at https://api.pixellab.ai/v2/openapi.json.
- The full Retro Diffusion Terms of Service.
- No hands-on quality comparison was done here. A short prototype that generates the steam launch and a hippo in each tool would settle the "looks hand-made" question empirically.
