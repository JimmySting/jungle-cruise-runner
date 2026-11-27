# Web game stacks for a pixel-art endless runner

Research for issue #2 (map #1). **Question:** which web engines/frameworks fit a TypeScript, pixel-art, top-down endless runner that must run on desktop (keyboard) and mobile browsers (portrait, touch), shipped as a free static site? This file has facts and comparisons only. The decision belongs in `docs/adr/0001-tech-stack.md`.

Gathered 2026-11-27. Versions, stars and dates come from the GitHub API and npm registry on that date. Bundle sizes were measured locally from the published npm tarballs (minified build, `gzip -c | wc -c`, default gzip level). They are whole-library sizes, before any tree-shaking.

## At a glance

| | Phaser | KAPLAY | PixiJS | Excalibur | Godot (web export) | Plain Canvas |
|---|---|---|---|---|---|---|
| Kind | Full 2D game framework | Small "fun-first" game library | 2D **renderer** only | Full 2D game engine, TS-native | Full engine + editor, exported to WASM | Browser API |
| Current stable | 4.2.1 (2026-07-09); v4.0.0 shipped 2026-04-10 | 3001.0.19 (2025-06-15); 4000 still alpha (alpha.27.1, 2026-05-12) | 8.23.0 (2026-11-11) | 1.0.1 (2026-11-13); v1.0.0 shipped 2026-11-08 | 4.7.2-stable (2026-08-18) | n/a |
| License | MIT | MIT | MIT | BSD-2-Clause | MIT | n/a |
| GitHub stars | ~40.8k | ~1.9k | ~48.9k | ~2.4k | ~121k | n/a |
| Min+gzip (whole lib) | ~355 KB (`phaser.min.js`); ~322 KB arcade-physics-only build | ~70 KB (`kaplay.mjs`) | ~256 KB (`pixi.min.mjs`) | ~185 KB (`excalibur.min.js`) | Multi-MB WASM + `.pck` (no official number; WASM gzips to ~1/4) | 0 |
| TypeScript | Bundled `.d.ts` (`types/phaser.d.ts`); source is JS | Bundled `.d.ts` | Written in TS | Written in TS | **No TS.** GDScript (C# can't export to web in Godot 4) | Native DOM types |
| Pixel-art switch | `pixelArt: true` | `crisp: true`, `letterbox`, `scale` | `scaleMode = 'nearest'` per texture source | `pixelArt: true` / `antialiasing: false`, `snapToPixel` | Project settings (Compatibility renderer) | `imageSmoothingEnabled = false` + CSS `image-rendering: pixelated` |
| Keyboard / touch / gamepad | Yes / yes (multi-pointer) / yes (opt-in) | Yes / touch→mouse / yes | Pointer only. No keyboard or gamepad | Yes / yes / yes | Yes / yes / yes | DIY via DOM APIs |
| Audio | Web Audio, HTML5 Audio fallback | Built-in `play()` | Not in core (`@pixi/sound` 6.0.3 add-on) | Web Audio mixer (`SoundManager`, reworked in 1.0) | Web Audio "Sample" playback by default since 4.3 | DIY Web Audio |
| Collision | Arcade (AABB/circle) + Matter.js | `area()` + `body()` components | None (DIY or add a lib) | Built-in collision + physics | Built-in | DIY |

## Per-stack notes

### Phaser 4
- **Scaling:** Scale Manager modes are `NONE`, `FIT`, `ENVELOP`, `RESIZE`, `EXPAND`, `WIDTH_CONTROLS_HEIGHT`, `HEIGHT_CONTROLS_WIDTH`, with `autoCenter` and `zoom`. It also has orientation helpers (`isPortrait`, `lockOrientation()`, `orientationchange` event) and fullscreen that must start from a `pointerup` handler. [Scale Manager docs](https://docs.phaser.io/phaser/concepts/scale-manager)
- **Pixel art:** `pixelArt` sets `antialias: false` and `roundPixels: true`, and the docs call it the best setting for pixel-art games. `smoothPixelArt` is a WebGL-only variant that keeps texel edges crisp and smooths the boundaries between them. [GameConfig typedef](https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig)
- **Input:** `input.activePointers` sets the max touch pointers (default 1). Gamepad is opt-in via `input.gamepad: true`. [GameConfig](https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig)
- **Audio:** Web Audio by default. `audio.disableWebAudio` switches to HTML5 Audio. [GameConfig](https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig)
- **Collision:** `physics.arcade` and `physics.matter`. [GameConfig](https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig)
- **v4:** A new node-based WebGL renderer replaces v3's pipelines, and a unified Filter system replaces FX and Masks. The API stays largely familiar, and a v3-to-v4 migration guide exists. Most tutorials and community answers online still target v3. [v4.0.0 release](https://github.com/phaserjs/phaser/releases/tag/v4.0.0)
- **AI-assistant friendliness:** The repo ships an official `skills/` directory of agent skill files covering scale-and-responsive, input-keyboard-mouse-touch, physics-arcade, audio-and-sound, v3-to-v4-migration and more. Training data is dominated by Phaser 3, so v4-specific APIs are a known drift risk. [repo `skills/`](https://github.com/phaserjs/phaser/tree/master/skills)

### KAPLAY (successor to Kaboom.js)
- **Scaling/pixel art:** `kaplay()` options include `width`, `height`, `scale`, `letterbox` (black bars to keep aspect), `crisp` (no antialiasing), `stretch`, `pixelDensity` (higher costs performance) and `texFilter`. [KAPLAYOpt](https://kaplayjs.com/docs/api/KAPLAYOpt/)
- **Input:** The Buttons API binds keyboard, mouse and gamepad through the `buttons` option and `onButtonPress`/`isButtonDown`. `touchToMouse` (default true) maps touch to mouse. `pressButton()`/`releaseButton()` can drive on-screen buttons on mobile. There is no dedicated multi-touch abstraction on the input guide. [Input guide](https://kaplayjs.com/docs/guides/input/), [KAPLAYOpt](https://kaplayjs.com/docs/api/KAPLAYOpt/)
- **Collision:** `area()` gives a shape (defaults to the sprite bounds) with `onCollide`/`onCollideUpdate`/`onCollideEnd`. `body()` makes it solid. Forces apply at the center of mass, with no torque. [Physics guide](https://kaplayjs.com/docs/guides/physics/)
- **Maturity:** It is the smallest community here (~1.9k stars), but very active (pushed 2026-11-26). The stable 3001 line last released 2025-06. The 4000 line has been in alpha for about a year, so you choose between an older stable line and a moving alpha. The `kaplay.js` bundle still includes `kaboom.js` compat. [releases](https://github.com/kaplayjs/kaplay/releases)
- **Size:** By far the smallest full game library, at ~70 KB gzip.

### PixiJS 8
- **Renderer only:** It covers WebGL, WebGPU and a Canvas fallback, a scene graph, and sprites. It has no game loop semantics beyond a ticker, and no physics, collision, keyboard, gamepad or core audio. [llms.txt / docs index](https://pixijs.com/llms.txt)
- **Pixel art:** Set `scaleMode: 'nearest'` on `TextureSource`. [Textures guide](https://pixijs.com/8.x/guides/components/textures), [TextureStyle API](https://pixijs.download/v8.23.0/docs/rendering.TextureStyle.html)
- **Input:** A federated event model for mouse, touch and pointer. Keyboard and gamepad are not covered. [Events guide](https://pixijs.com/8.x/guides/components/events)
- **Audio:** The separate `@pixi/sound` package (v6.0.3 on npm).
- **AI friendliness:** Publishes an official `llms.txt` with per-topic Markdown docs pinned to v8.23.0. It was the only candidate whose `llms.txt` resolved (HTTP 200). Phaser, KAPLAY, Excalibur and Godot returned 404.
- **Fit:** Very mature (~48.9k stars, written in TS). You would build the game layer (input, collision, audio, scenes) yourself.

### Excalibur 1.0
- **Scaling:** `DisplayMode` values are `Fixed` (default), `FitScreen`, `FillScreen`, `FitContainer`, `FillContainer`, plus the clipping modes `FitScreenAndFill`, `FitContainerAndFill`, `FitScreenAndZoom`, `FitContainerAndZoom` (safe-area via `Screen.contentAreaOffset`). It applies HiDPI scaling automatically, and `suppressHiDPIScaling: true` turns it off. The docs note very large canvases (≥~4000px) can fail on mobile. [Screens docs](https://excaliburjs.com/docs/screens)
- **Pixel art:** `antialiasing: false` gives sharp pixels. `pixelArt: true` gives a texel-snapping sampler that antialiases texel boundaries, similar in spirit to Phaser's `smoothPixelArt`. `snapToPixel` defaults to false. [EngineOptions API](https://excaliburjs.com/api/interface/EngineOptions/), [Pixel Art docs](https://excaliburjs.com/docs/pixel-art/)
- **Input:** Keyboard, pointer (mouse/touch) and gamepad are built in. [Input docs](https://excaliburjs.com/docs/input)
- **Audio/collision:** v1.0 added a Web Audio mixer and sound manager and faster physics. Collision types are built in (`CollisionType.Active` etc.). [v1.0.0 release](https://github.com/excaliburjs/Excalibur/releases/tag/v1.0.0), [Engine docs](https://excaliburjs.com/docs/engine)
- **Maturity:** It reached 1.0 on 2026-11-08, just 19 days before this research. The release brought many breaking changes (ESM-only, ms time units, getters, sound API rework, legacy APIs removed) and ships codemods. The community is small (~2.4k stars), so AI training data mostly reflects pre-1.0 APIs.

### Godot 4 web export
- **Renderer:** Compatibility (WebGL 2) only. Forward+, Mobile and WebGPU are unsupported. Safari has extra WebGL 2 issues. [Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)
- **Language:** GDScript. **Godot 4 C# projects cannot export to web.** There is no TypeScript path, which conflicts with the map's TS assumption.
- **Threads/headers:** Single-threaded export has been the default since 4.3 and needs no SharedArrayBuffer. Thread or GDExtension support needs COOP/COEP headers, or the PWA service-worker workaround.
- **Mobile:** The docs say web exports run on mobile, but native exports "perform significantly better". WASM adds overhead. Custom export templates with unused features removed shrink the payload.
- **Audio:** Default Sample playback (Web Audio) has low latency but no AudioEffects, reverb/doppler or procedural audio. Stream playback adds latency.
- **Hosting:** Serve `.wasm` as `application/wasm`. GitHub Pages gzips on the fly. itch.io and GitLab Pages do not.
- **Workflow:** Editor-centric, with scenes in `.tscn` text files. Download size is the largest of all options.

(All Godot bullets: [Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html).)

### Plain Canvas 2D / WebGL
- No dependency and zero bundle cost. Pixel art needs `ctx.imageSmoothingEnabled = false`, CSS `image-rendering: pixelated`, and manual integer scaling and devicePixelRatio handling.
- You write everything yourself: loop and fixed timestep, input (KeyboardEvent, Pointer Events, Gamepad API), Web Audio unlock on first gesture, collision (AABB is enough for a top-down runner), and asset loading. Primary refs are the MDN Canvas, Pointer Events, Gamepad and Web Audio API docs.
- AI assistants handle vanilla Canvas very well because it is stable, standard API.

## Build tool: Vite
- Vite 8.4.0 (2026-11-26), MIT, ~84k stars. Phaser, PixiJS, KAPLAY (`create-kaplay`) and Excalibur (`create-excalibur`) all offer Vite-based starters/templates.
- Static deploy guide: for GitHub Pages project sites set `base: '/<REPO>/'`, set Pages Source to "GitHub Actions", and use a workflow that builds and uploads `./dist`. Netlify deploys via CLI (`netlify deploy --prod`) or a Git import with branch/PR preview deploys. [Vite static deploy](https://vite.dev/guide/static-deploy)

## Free static hosting

| Host | Relevant limits / facts | Source |
|---|---|---|
| GitHub Pages | 1 GB published site, soft 100 GB/month bandwidth, soft 10 builds/hour (does not apply to custom Actions workflows). On-the-fly gzip. Custom response headers are not documented on the limits page (Godot threads would need the PWA workaround) | [GH Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Godot web export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) |
| itch.io | HTML5 ZIP: ≤1,000 files, ≤500 MB extracted, ≤200 MB per file, ≤240-char paths. The "mobile friendly" flag gives click-to-launch fullscreen on mobile. Optional auto fullscreen button. No on-the-fly compression | [itch.io HTML5 docs](https://itch.io/docs/creators/html5) |
| Netlify | Free plan is credit-based, 300 credits. Bandwidth costs 20 credits/GB and a production deploy 15 credits, so the plan covers about 15 GB, or about 20 prod deploys, if spent on one thing alone | [Netlify pricing](https://www.netlify.com/pricing/) |

## Observations relevant to the decision (not a decision)
- **Fully in scope with TS + batteries:** Phaser, KAPLAY and Excalibur all cover scaling, keyboard, touch, gamepad, audio and collision out of the box.
- **Biggest community / AI training data:** Phaser (mostly v3-era) and PixiJS. Phaser ships first-party agent skill files for v4, and PixiJS ships an `llms.txt`.
- **Smallest payload:** Plain Canvas (0) < KAPLAY (~70 KB) < Excalibur (~185 KB) < PixiJS (~256 KB, renderer only) < Phaser (~322–355 KB) << Godot (multi-MB WASM).
- **Version-churn risk:** Phaser 4 (new since 2026-04), Excalibur 1.0 (new since 2026-11) and the KAPLAY 4000 alpha all mean assistant knowledge may lag the current API. PixiJS 8 and KAPLAY 3001 are the most settled lines.
- **Godot web** conflicts with the TypeScript assumption and is the heaviest on mobile web.
- **PixiJS** or **plain Canvas** mean building input, audio and collision yourself. For a top-down runner with AABB dodging, that is a modest amount of code.
- **Hosting:** Any of the JS options deploy as a Vite `dist/` to GitHub Pages (same repo, Actions) or itch.io (ZIP). Netlify's free tier is now credit-metered.
