# Sprite grids are the only art source; the atlas is built, not committed

Every sprite and tile exists only as a **sprite grid**: a text file under `art/`, one character per pixel, each character a colour from the single locked palette. The repo holds no PNGs. A Vite plugin renders every grid and packs them into one sprite sheet plus JSON atlas, both in the dev server and in `pnpm build`. Hand cleanup, which every asset needs, edits the grid text against an upscaled preview from `pnpm art:preview`. Claude writes the art and can author and edit text precisely but cannot paint. Grids also stay on the palette and at exact size by construction (see [issue #14](https://github.com/JimmySting/jungle-cruise-runner/issues/14)), and text diffs make every art change reviewable. Keeping the grid as the only copy means a PNG and its grid can never disagree.

This is a deliberate throwback: modern 2D projects commit editor files (`.aseprite`, `.png`) as the source. Do not commit rendered PNGs or the atlas, and do not paint cleanup in an editor.

## Considered options

- **Editor-first cleanup (Pixelorama, LibreSprite) on rendered PNGs**: more natural for pixel art, but the painted PNG becomes the real source, the grid goes stale, and hand-painted pixels can't be turned back into a clean grid. Deferred: an editor may be added only in a way that keeps the grid the source.
- **Commit rendered PNGs next to the grids**: art can be viewed on GitHub, but the PNGs go stale when a grid changes and every change shows up in two places.
- **Render grids to textures at runtime in Phaser**: needs no build step, but it is non-standard for Phaser loading, and a separate Node renderer is still needed for previews.

## Consequences

- Reversing is cheap at first (render once, commit PNGs, switch to an editor) but becomes one-way once anyone paints on the PNGs.
- A broken plugin would ship no art, so the smoke test asserts the atlas loads.
- The repair crate's reserved accent colour and the character map are enforced by the renderer, so off-palette or misused colours fail the build.
