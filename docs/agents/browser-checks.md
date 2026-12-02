# Browser checks

How to see and drive the running game from the browser pane, for acceptance criteria that unit tests can't reach (input, audio, layout, feel).

## Start it

`preview_start` with `dev` (`.claude/launch.json`), then navigate to `http://localhost:8080/jungle-cruise-runner/`. Vite serves the app only under that base path; the bare origin is a 404.

Add `?seed=N` to lay out the same river every run. Seed 96 sinks a hands-off run in under 20 s (`e2e/boot.spec.ts`).

## Read state

Prefer these to screenshots: they are the same hooks the smoke test asserts on.

- `#game-container` attributes, written by `Run.ts`: `data-phase` (a `Phase`: `title`, `running`, `held`, `sinking`, `report`), `data-distance` (whole metres), `data-music`, `data-sfx`, `data-muted`.
- `window.game`: the Phaser `Game`. `window.game.scene.getScene('Run').session` is the core `Session` (private in TypeScript, reachable at runtime): `phase`, `run.launch`, `landscape`, `hint` and the rest of `src/core/session.ts`.
- Dev builds only: `await import('/jungle-cruise-runner/src/game/audio-context.ts')` gives the shared `context`; patch `AudioBufferSourceNode.prototype.start` to log which sounds play.

## Drive it

- Keys and taps: real `computer` clicks and key presses, or `window.dispatchEvent(new KeyboardEvent('keydown', { key }))`. The game listens on `window`.
- Looking away: `window.dispatchEvent(new Event('blur'))`, or redefine `document.hidden` and dispatch `visibilitychange`.
- Phone layout: `resize_window` preset `mobile`, then reload; reset to `desktop` when done.

## Report

Name each acceptance criterion you checked, how, and what you saw. Name each one you couldn't check: the PR carries it as a by-hand check for the user.
