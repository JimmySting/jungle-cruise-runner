# Game rules live in a pure TypeScript core, separate from Phaser

The game's rules — movement step (acceleration, drag, current, banks), difficulty curve, spawner and set-piece placement, shuffle-bag pools with cross-run memory, hull / grace period / spent hazards, crate spawning — are plain TypeScript modules that never import Phaser. Phaser scenes feed input into the core, step it, and render its state. This lets the spec's hard rules (always a way through, no damage without a tell, crate never behind an unavoidable hit) be unit-tested in Vitest without a browser, lets agents work on rules headlessly, and limits how much code depends on Phaser 4, which is young and thinly documented (see [ADR 0001](0001-tech-stack.md)).

## Considered options

- **Rules inside Phaser scenes and Arcade bodies**: less code up front and the usual Phaser style, but hard rules could then only be checked by playing, and Arcade physics would own the movement feel.

## Consequences

- Collision (launch hull hitbox vs smaller obstacle hitboxes, close shaves, nuisance areas) is plain AABB/circle math in the core. Arcade physics goes unused; ADR 0001's "Arcade only" stands as "no Matter.js".
- Testing is Vitest on the core plus a small Playwright smoke test; feel and devices are verified by hand.
