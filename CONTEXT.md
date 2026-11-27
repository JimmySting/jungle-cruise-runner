# Jungle river runner — game spec

High-level spec, built up one wayfinder decision at a time. Terms are defined in [GLOSSARY.md](GLOSSARY.md); hard-to-reverse trade-offs live in [docs/adr/](docs/adr/).

## Movement

Decided in [How should the boat move and feel?](https://github.com/JimmySting/jungle-cruise-runner/issues/5) after play-testing a [throwaway prototype](https://github.com/JimmySting/jungle-cruise-runner/blob/prototype/boat-movement/prototypes/boat-movement.PROTOTYPE.html) (variant 3, "free drifty").

- **Free 2D steering inside the banks.** No lanes. The boat can sit anywhere on the water between the two banks.
- **Momentum and drift.** Steering accelerates the boat; drag bleeds speed off when input stops. The boat feels like a heavy steam launch, not a cursor: it overshoots a little and needs steering ahead of time.
- **The current pushes the boat down-screen.** With no input the boat drifts toward the bottom of the screen. Holding up fights the current to move higher on screen (more time to react to what's coming); down lets the current carry it.
- **Up/down moves the boat on screen; it is not a throttle.** Scroll speed is set by the game, not the player. Difficulty raises it over a run (see zones + difficulty ramp, still to be decided).
- **Banks are soft walls.** Hitting a bank stops the boat and bounces it back a little. Whether bank contact also costs hull health is left to the obstacle catalog.
- **Rejected:** lanes (too stiff for a steamboat on a winding river), steering with no momentum (feels like a cursor), throttle (makes scroll speed a player choice, which tangles the score and difficulty model).

Tuning values (acceleration, drag, current strength, top speed) are decided during the build, not here.

## Tone and identity

Decided in [What is the game's tone, identity, and how does wit show up?](https://github.com/JimmySting/jungle-cruise-runner/issues/6).

- **Title: *Full Steam Astray*.** The launch is named the ***Probably Fine***. Both are original; nothing borrowed from existing jungle-river properties.
- **No skipper (for early iterations).** There is no on-screen character delivering lines. The *Probably Fine* is the hero; the world comments on it.
- **Voice: the River Authority.** A fussy, official, unseen bureaucracy that posts the bank signs and files the incident reports. Copy refers to the boat in the third person ("The *Probably Fine* was, in the end, not."), never "you".
- **Humor priority: deadpan, then puns, then slapstick.** Deadpan understatement leads; puns live mostly in names (signs, zones, ranks); slapstick is carried by obstacle behavior and animation, not text.
- **Wit vehicles:**
  - **Incident reports** (game over): a stamped River Authority form with a *Cause:* line naming the obstacle that dealt the final hit, a deadpan remark drawn from a pool for that obstacle type (generic fallback), and the run's distance rank.
  - **Bank signs**: rare ambient signs, plus signs at zone entries and distance milestones. Flavor only.
  - **Distance ranks**: an absurd naval ladder (e.g. "Bilge Apprentice" → "Admiral of Damp") awarded by distance thresholds, shown on the incident report.
  - **Title tagline**: a rotating deadpan line under the title on the title screen. No loading-screen jokes.
  - **Zone names** and **gag obstacle behaviors**: content decided in the zones and obstacle-catalog work, under these tone rules. Every gag must still read instantly as a hazard.
- **Freshness: shuffle-bag pools with cross-run memory.** Each pool (per obstacle type, per zone, taglines, signs) deals lines without repeats until exhausted, and lines already seen in earlier runs (remembered in localStorage) are dealt after unseen ones.
- **Hard rule: wit never blocks play.** No joke text covers the river during a run, and no joke carries information needed to survive.
- **Rejected:** a visible skipper with quip bubbles and an unseen narrator (deferred, not ruled out forever; a skipper could return after the MVP), second-person copy, newspaper-headline and tombstone game-over formats, pure-random line selection.

Actual line content, rank names, and thresholds are written during the build, not here.

## Tech stack

Decided in [Which tech stack do we build on?](https://github.com/JimmySting/jungle-cruise-runner/issues/7). Rationale and rejected alternatives live in [ADR 0001](docs/adr/0001-tech-stack.md).

- **Engine:** Phaser 4, pinned to `~4.2.x`, Arcade physics only (no Matter.js).
- **Build:** Vite + strict TypeScript, from the official Phaser Vite + TS template.
- **Tooling:** pnpm; Node v24.22.3 pinned in `.nvmrc`.
- **Hosting:** GitHub Pages from this repo, deployed by a GitHub Actions workflow. No itch.io mirror for now.
