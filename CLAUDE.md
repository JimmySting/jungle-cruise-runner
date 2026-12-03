## Agent skills

### Issue tracker

Issues tracked in GitHub Issues for JimmySting/jungle-cruise-runner via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at repo root. See `docs/agents/domain.md`.

### Browser checks

Verifying a change in `src/game/` in the browser pane: see `docs/agents/browser-checks.md`.

### Coding standards

Review against `CODING_STANDARDS.md`.

## Dev commands

Toolchain: Node from `.nvmrc`, pnpm from `packageManager` (via Corepack).

- `pnpm dev`: dev server at `http://localhost:8080/jungle-cruise-runner/`.
- `pnpm dev --host`: same, also reachable from a phone on the LAN.
- `pnpm build`: typecheck, then production build to `dist/`.
- `pnpm preview`: serve `dist/` at `/jungle-cruise-runner/`.
- `pnpm typecheck`: `tsc` only (app, then `e2e/`, `scripts/`, `music/`).
- `pnpm lint`: ESLint (type-aware; bans `phaser` imports in `src/core/`).
- `pnpm format`: Prettier, writes fixes.
- `pnpm format:check`: Prettier, check only.
- `pnpm test`: Vitest unit tests for the core and `scripts/`, single run.
- `pnpm test <file>`: run one test file.
- `pnpm test:smoke`: Playwright smoke test (Chromium) of the production build in `dist/`, served at `/jungle-cruise-runner/`. Run `pnpm build` first. Fails if port 4173 is taken; set `SMOKE_PORT` to use another. One-time setup: `pnpm exec playwright install chromium`.
- `node music/<track>/generate.ts`: run a track's generator. Rewrites `music/<track>/song.json` and prints a `beepbox.co/#…` link to listen to it.
- `pnpm audio:encode <track>`: local only, needs ffmpeg (`brew install ffmpeg`). Encodes `music/wav/<track>.wav` (exported by hand from BeepBox from bar 1 with the intro, one loop and no outro; gitignored) into `src/assets/audio/<track>.webm` (Opus) and `.mp3`, plus `<track>.loop.json` with the loop points from `song.json`. Commit those three files; CI never runs ffmpeg.
- `pnpm art:preview <sprite>`: renders every frame of `art/<sprite>.grid` at 8×, once over a water tile and once over a checkerboard, into `art/preview/<sprite>/` (gitignored). Review it, then clean up by editing the grid text and rerunning.
- `pnpm sfx:links`: print a ZzFX designer link for every named sound in `src/game/sfx.ts`. Open one, tweak it in the designer, and paste the array back into `sfx.ts`.
- `pnpm worktrees:clean`: dry run listing git worktrees safe to remove (PR merged into `main`; or idle 24h+ with no commits beyond `origin/main`, or with HEAD equal to its pushed `origin` branch, whose local branch is kept; no uncommitted changes or untracked or ignored files beyond regenerable output). Add `--yes` to remove them and their local branches, `--keep-branches` to keep the branches, `--min-age HOURS` to change the idle window. Never touches the main checkout, the current worktree, locked worktrees or remote branches.
- `pnpm context:report`: start, peak and per-source context use of this repo's 5 latest Claude Code sessions (all worktrees) and their subagents. Pass transcript paths to report those instead.
- `pnpm skills:sync`: vendor Phaser's first-party skills from the installed package into `.claude/skills/phaser-*` (physics skills excluded). Run by hand after bumping Phaser and commit the output; see `.claude/skills/PHASER-SKILLS.md`.

CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck and tests on every PR and push to `main`, plus a `build` job whose `dist/` artifact the `smoke` job runs `test:smoke` against.

## Code layout

- `src/core/`: the pure game core. Core never imports Phaser (ADR 0002).
- `src/game/`: Phaser scenes that feed input to the core and render its state. Phaser 4 only; check `phaser-v3-to-v4-migration` when unsure an API still exists.
- `src/game/dev/`: dev-only tools in plain DOM, such as the tuning panel. `src/main.ts` imports them behind `import.meta.env.DEV`, so they never ship.
- `scripts/`: Node dev scripts, run directly by Node (type stripping).
- `music/`: one folder per track, holding its generator (`generate.ts`) and the BeepBox JSON it emitted (`song.json`). Helpers live in `scripts/audio.ts`. `src/game/music.ts` globs the encoded files in `src/assets/audio/` so the build emits them hashed.
- `src/game/sfx.ts`: every SFX as a named ZzFX parameter array, rendered at runtime by the vendored `src/game/vendor/zzfx.js` (no SFX audio files).
- `art/`: `palette.hex` (the palette's colours), `palette.txt` (the character map, which must cover the palette exactly) and one `<sprite>.grid` per sprite, the only art source. Only `crate.grid` may use the repair crate's accent. `scripts/art-plugin.ts` builds them into `atlas.png` + `atlas.json` in dev and build; never commit rendered output (ADR 0003).
