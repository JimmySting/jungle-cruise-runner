## Agent skills

### Issue tracker

Issues tracked in GitHub Issues for JimmySting/jungle-cruise-runner via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at repo root. See `docs/agents/domain.md`.

## Dev commands

Toolchain: Node from `.nvmrc`, pnpm from `packageManager` (via Corepack).

- `pnpm dev`: dev server at `http://localhost:8080/jungle-cruise-runner/`.
- `pnpm dev --host`: same, also reachable from a phone on the LAN.
- `pnpm build`: typecheck, then production build to `dist/`.
- `pnpm preview`: serve `dist/` at `/jungle-cruise-runner/`.
- `pnpm typecheck`: `tsc` only (app, then `e2e/`).
- `pnpm lint`: ESLint (type-aware; bans `phaser` imports in `src/core/`).
- `pnpm format`: Prettier, writes fixes.
- `pnpm format:check`: Prettier, check only.
- `pnpm test`: Vitest unit tests for the core, single run.
- `pnpm test <file>`: run one test file.
- `pnpm test:smoke`: Playwright smoke test (Chromium) of the production build in `dist/`, served at `/jungle-cruise-runner/`. Run `pnpm build` first. One-time setup: `pnpm exec playwright install chromium`.

CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck and tests on every PR and push to `main`, plus a `build` job whose `dist/` artifact the `smoke` job runs `test:smoke` against.

## Code layout

- `src/core/`: the pure game core. Core never imports Phaser (ADR 0002).
- `src/game/`: Phaser scenes that feed input to the core and render its state.
