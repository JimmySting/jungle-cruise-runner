---
name: pixel-art
description: Making the game's pixel art. Use when drawing, editing or cleaning up a sprite or tile (sprite grid), or adding animation or tell frames.
---

# Pixel art

Every sprite and tile is a **sprite grid**: a text file `art/<sprite>.grid`, one character per pixel, each character a palette colour. Claude writes the grid, the human cleans it up against an upscaled preview, and the build renders every grid into one sprite sheet plus a Phaser atlas. The grid is the only source of truth; commit the grid and nothing rendered from it ([ADR 0003](../../../docs/adr/0003-sprite-grids-built-into-atlas.md)).

Reference: [`GRID.md`](GRID.md) (file format with a worked example, the character map, every error the build enforces). Read it before writing or changing a grid.

Drawing sprites in game (loading the atlas, playing animations) belongs to the `phaser-loading-assets` and `phaser-animations` skills, not here.

## Art rules

Every grid. The reasons live in `CONTEXT.md`, Art direction.

- **One locked palette.** Only characters from the character map, plus `.` for transparent. Zones get their look from a subset of the palette or a tint in code, never from new colours.
- **Top-down 3/4 view.** Water and banks are flat. Objects (animals, rocks, trees, gags) show a little of their front face so they read as what they are. The launch's bow points up-screen.
- **Code does effects.** Anything code can do (flash, shake, tint, bob, particles) is done in code, not drawn. Steam puffs are particles; the hit flash and wobble are code.
- **Small animation budget.** Frame counts per animation:

  | Animation      | Frames |
  | -------------- | ------ |
  | Launch bob     | 2      |
  | Obstacle loop  | 2–4    |
  | Tell           | 2–3    |
  | Slapstick beat | 4–6    |
  | Water ripples  | 3      |

- **The crate's accent is reserved.** The repair crate carries a colour no obstacle may use, so nothing on the river can look like a pickup. Only `crate.grid` may use it; the build rejects it anywhere else.
- **Read at a glance.** Nuisances (whirlpool, reeds, eddy) are part of the water surface: swirls, ripples, plants growing from the water. Hazards are solid things on or above the water.

## Size table

The game renders at 180 px wide and 320–400 px tall, on a 16 px tile grid, scaled up by whole numbers only. Every frame of a sprite is the size its header declares.

| Asset                                 | Size (w × h)                       |
| ------------------------------------- | ---------------------------------- |
| Tile (water, bank)                    | 16 × 16                            |
| The launch, the _Probably Fine_       | 16 × 24                            |
| Obstacle                              | 1–2 tiles: 16 × 16 up to 32 × 32   |
| Gag obstacle (piano, rubber duck)     | About launch-sized: 16 × 24        |
| River between the banks (for context) | About 128 px wide, banks ≥ 16 each |

Sizes may be tuned during the build; when one changes, change it here too.

## Grid loop

1. **Brief.** Open the grid with `#` comment lines saying what the sprite is and how it should read, as `art/launch.grid` and `art/water.grid` do. The comment is the brief the cleanup is judged against.
2. **Draft.** Write `art/<sprite>.grid` to [`GRID.md`](GRID.md), at the size in the size table, following the art rules. Build frames after the first by copying the first and changing only the pixels that move.
3. **Preview.** Run `pnpm art:preview <sprite>`. It prints the build's errors and stops, or writes every frame at 8× into `art/preview/<sprite>/` (gitignored), as `<animation>-<k>-water.png` and `<animation>-<k>-checker.png`. Open the images and check them yourself first: the silhouette reads against both backgrounds, the outline is closed, frames line up with each other, the view is 3/4.
4. **Clean up.** Fix what you saw by editing the grid text, and rerun the preview. Then hand the human the preview paths and a line on what changed since the last round. They answer in words ("stack too short", "hull reads as a blob") or edit the grid themselves; translate their words into grid edits, rerun and hand over again. Hand cleanup is required for every asset, so this step always includes the human.
5. **See it in game** (when the game draws the sprite). `pnpm dev` rebuilds the atlas whenever a grid changes and shows build errors in the browser's error overlay.

Done when the preview runs clean and the human has approved the latest previews in so many words. A grid the human has not seen is still a draft.

## Tell frames

A **tell** is the visible warning an obstacle gives before it can deal damage. Tells (and slapstick beats) are extra frames written by hand in the same grid as the base sprite, as their own `anim` line. Every tell frame is built from the base sprite's own pixels and colours, so it looks like the sprite it belongs to:

- Start each tell frame as a copy of a base frame, then change only the pixels the tell needs. The frame keeps the sprite's size, so a tell that shows less of the sprite (bubbles, a peek) leaves the rest transparent or water-coloured, the same size as the full sprite.
- Use only colours the base sprite already uses, unless the tell adds water marks (ripples, bubbles), which take the water tile's colours.
- Order the frames from the first warning to the full reveal. The hippo's tell runs bubbles → peek → full head.
- The tell must stay readable at top scroll speed, so make each step a clear change in silhouette, not a shade shift. Anything entering from the side tells on the water first (the croc's eyes and V-ripple leaving the bank).

When the base sprite changes, update its tell frames in the same edit, so they never drift from it.
