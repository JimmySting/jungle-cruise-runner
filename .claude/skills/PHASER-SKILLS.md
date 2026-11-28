# Vendored Phaser skills

The `phaser-*` skills in this directory are copied from Phaser 4.2.1's
first-party skills (`node_modules/phaser/skills/`). Do not edit them by hand:
re-run `pnpm skills:sync` after bumping Phaser and commit the result.

Changes from upstream:

- Each skill lives in `phaser-<name>/` and its frontmatter `name` matches.
- Links between vendored skills point at the renamed directories. Links to
  the excluded skills are left as they are and do not resolve.
- Not vendored: physics-arcade, physics-matter (ADR 0002 rules out physics bodies).

Vendored skills (26): phaser-actions-and-utilities, phaser-animations, phaser-audio-and-sound, phaser-cameras, phaser-curves-and-paths, phaser-data-manager, phaser-events-system, phaser-filters-and-postfx, phaser-game-object-components, phaser-game-setup-and-config, phaser-geometry-and-math, phaser-graphics-and-shapes, phaser-groups-and-containers, phaser-input-keyboard-mouse-touch, phaser-loading-assets, phaser-particles, phaser-render-textures, phaser-scale-and-responsive, phaser-scenes, phaser-sprites-and-images, phaser-text-and-bitmaptext, phaser-tilemaps, phaser-time-and-timers, phaser-tweens, phaser-v3-to-v4-migration, phaser-v4-new-features.

## Phaser license

The MIT License (MIT)

Copyright (c) 2026 Richard Davey, Phaser Studio Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
