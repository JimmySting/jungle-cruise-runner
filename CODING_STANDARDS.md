# Coding standards

The rules a reviewer applies to a diff. Lint, Prettier and `tsc` already enforce the mechanical ones (`pnpm lint`); this file holds only the judgement calls.

A finding under a rule here is **blocking**: the implementer fixes it before merging. Report a smell outside these rules as a suggestion. When a smell keeps coming back, turn it into a rule: a lint rule if it is mechanical, a line here if not.

## Placement

- **Rules live in the core.** A game rule (what an input does, when a phase changes, what a hit costs) goes in `src/core/` with a unit test. A scene reads input, passes it to the core and draws what the core reports. A branch in a scene that decides an outcome is a rule in the wrong place (ADR 0002). Lint only bans the Phaser import; this rule covers the logic.
- **Reuse the tested helper.** Before writing a conversion, clamp or lookup, look in `src/core/` for one that already exists (`clientToView`, `sizeView`, `steerToward`). A second copy of logic that has a tested home is blocking, even when it's short.
- **Dev tools stay out of production.** Anything only for tuning or debugging lives in `src/game/dev/` behind `import.meta.env.DEV`.

## The spec is `CONTEXT.md`

- **Spec deviations are never silent.** When the code departs from a rule in `CONTEXT.md` or the ticket (for example the NEW RECORD flash over the water), the same change records the exception in `CONTEXT.md` and names it in the PR. Code that contradicts the spec without that is blocking.
- **One name per concept.** Code, comments and tests use `GLOSSARY.md`'s terms (Launch, Reach, Hold, Input lockout…). When an interface says one word and its implementation another (`drag` vs `touch`), pick the glossary's word everywhere.

## Types and names

- **Name a repeated union.** A literal union written in more than one place (`'music' | 'sfx'`, `'again' | 'title'`) gets a named type next to the type it belongs to, and every use refers to that name.
- **One mapping, one place.** When two branches turn the same input into the same outcome (`'again'` → running, `'title'` → title), write the mapping once and have both use it.
- **Names say what a return means.** A boolean return that can't be guessed from the function name gets a name that says it, or a doc comment that does when renaming would ripple too far.

## Comments

- **File header.** Each module in `src/core/` and `src/game/` opens with a `//` header: what it is, in glossary terms, and who steps or calls it.
- **Doc comment per export and field**, giving units whenever there is a number: native px, device px, client px, seconds, ms, ticks.
- **Doc comments track the code.** A diff that changes behaviour updates every doc comment describing it, including fields it didn't touch (`lockoutRemaining`, `KeyPress.repeat`). A stale doc comment is blocking.
- **Shortcuts are labelled.** A known limit is marked `// shortcut: <the limit>, <when to upgrade>`. A shortcut copied into a second place is no longer a shortcut: fix it (see _Reuse the tested helper_).
- **Inline comments say why**, in one line, and never restate the code.

## Tests

- **Tests go through the public interface** (`createSession`, `createRun`, `step`, `press`, `key`) and never through internal state.
- **Follow the test file's style.** Use its helpers (`fresh`, `hold`, `startBy`), `it.each` tables with `$`-named cases, and its named constants over bare literals.
- **Every acceptance criterion has a check**: a unit test, a smoke test in `e2e/boot.spec.ts`, or a by-hand check named in the PR. A criterion with none of these is blocking.
- **Smoke tests assert on the container hooks** (`data-phase`, `data-distance`, `data-music`…), not on pixels or timing.
