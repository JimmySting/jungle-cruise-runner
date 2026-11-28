# Phaser 4 + Vite + TypeScript, deployed to GitHub Pages

_Full Steam Astray_ is built on **Phaser 4** (pinned to `~4.2.x`, Arcade physics only) with **Vite** and **strict TypeScript**, started from the official Phaser Vite + TS template, managed with **pnpm** on **Node v24.22.3** (`.nvmrc`), and deployed as a static `dist/` to **GitHub Pages** from this repo via a GitHub Actions workflow. Phaser is the only candidate that covers everything the spec needs out of the box (pixel-art scaling, portrait scaling, multi-touch, keyboard, gamepad, Web Audio, collision) while also having the largest community and first-party v4 agent skill files, which matters for an AI-assisted hobby build. Facts behind this choice: [web-game-stack research](https://github.com/JimmySting/jungle-cruise-runner/blob/research/web-game-stack/research/web-game-stack.md).

## Considered options

- **KAPLAY 3001**: smallest (~70 KB gz) and pleasant API, but touch is mapped to mouse with no real multi-touch abstraction (a risk for portrait touch controls), the stable line last shipped 2025-06, and 4000 is still alpha.
- **Excalibur 1.0**: TS-native and fully featured, but 1.0 shipped 2026-11-08 with many breaking changes and a small community, so assistant knowledge mostly reflects pre-1.0 APIs.
- **PixiJS 8 / plain Canvas**: renderer only (or nothing). Input, audio and collision would be hand-built; modest code for AABB dodging, but effort spent on non-game plumbing.
- **Godot 4 web export**: rejected outright. No TypeScript path (C# can't export to web), multi-MB WASM payload, and weakest on mobile browsers.
- **Matter.js physics**: rejected. The movement model (momentum, drag, current) is simple velocity math and dodging needs only AABB/circle overlap; Matter would add weight and make feel harder to tune.
- **Netlify / itch.io hosting**: Netlify's free tier is now credit-metered; itch.io has no on-the-fly compression. GitHub Pages is free, same-repo, and gzips. No itch.io mirror for now.

## Consequences

- Phaser's ~320–355 KB gz payload is accepted for a portfolio site.
- Phaser 4 is young (2026-04) and most online/training material targets v3, so code is checked against v4 docs and Phaser's v4 agent skill files vendored into `.claude/skills/`; the minor version is bumped deliberately, not automatically.
- GitHub Pages project sites need Vite `base: '/jungle-cruise-runner/'`.
