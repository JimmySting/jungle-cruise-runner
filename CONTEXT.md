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

## Touch controls

Decided in [How do touch controls work on mobile?](https://github.com/JimmySting/jungle-cruise-runner/issues/8) after play-testing a [throwaway prototype](https://github.com/JimmySting/jungle-cruise-runner/blob/prototype/touch-controls/prototypes/touch-controls.PROTOTYPE.html) of five schemes.

- **Drag steering.** One thumb, put down anywhere on the screen. The launch steers toward where it was at touch-down plus the thumb's movement since, scaled by a gain. Movement is relative: the launch never jumps to the finger.
- **Both axes from one thumb.** Moving the thumb up fights the current; holding the thumb still holds the launch's position against the current. Lifting the thumb removes all input, so the current carries the launch down-screen.
- **Momentum still applies.** Drag steering sets where the launch is heading, not where it is. The drifty movement model (acceleration, drag, current) stays the same as with the keyboard.
- **Thumb stays clear of what's coming.** The thumb can rest anywhere, usually low on the screen below the launch, so it doesn't cover obstacles ahead.
- **Desktop keyboard is unchanged:** arrows/WASD steer, as in the Movement section.
- **Rejected:** floating virtual joystick, left/right tap zones (can't steer sideways while fighting the current), on-screen buttons, tilt (needs permission and HTTPS on iOS, and portrait auto-rotation gets in the way).

The gain and how far the launch must be from its target before full steering applies are tuned during the build, not here.

## Tech stack

Decided in [Which tech stack do we build on?](https://github.com/JimmySting/jungle-cruise-runner/issues/7). Rationale and rejected alternatives live in [ADR 0001](docs/adr/0001-tech-stack.md).

- **Engine:** Phaser 4, pinned to `~4.2.x`, Arcade physics only (no Matter.js).
- **Build:** Vite + strict TypeScript, from the official Phaser Vite + TS template.
- **Tooling:** pnpm; Node v24.22.3 pinned in `.nvmrc`.
- **Hosting:** GitHub Pages from this repo, deployed by a GitHub Actions workflow. No itch.io mirror for now.

## Obstacles

Decided in [What obstacles are in the river and how do they behave?](https://github.com/JimmySting/jungle-cruise-runner/issues/9).

- **Two kinds.** A **hazard** costs one hull on contact and is the only thing that can be named as the *Cause*. A **nuisance** deals no damage; it disrupts the drift model, which matters because it pushes the launch into hazards.
- **Read at a glance.** Nuisances are always part of the water surface (swirls, ripples, plants growing from the water). Hazards are always solid things on or above the water. Gag obstacles are solid, so always hazards.
- **Four behavior classes.** Every obstacle has exactly one:
  - **Static**: fixed to the riverbed, scrolls with the river.
  - **Drifting**: carried by the current, so comes down-screen faster than the scroll.
  - **Patrolling**: follows its own path regardless of the launch.
  - **Reactive**: responds to the launch's nearness or position. Most slapstick lives here.
- **Core hazards:**

  | Hazard | Class | Tell | *Cause* |
  |---|---|---|---|
  | Rock | static | visible from the top of the screen | *Unscheduled Geological Contact* |
  | Snag (dead tree leaning off a bank) | static | visible from the top of the screen | *Arboreal Obstruction* |
  | Log | drifting (slow spin, slight sideways slide) | visible upstream | *Floating Timber (Unlicensed)* |
  | Crocodile | patrolling (crosses the river from a bank) | eyes + V-ripple leaving the bank | *Reptile, Crossing* |
  | Hippo | reactive (submerged; surfaces when the launch lines up) | bubbles where it will rise | *Hippopotamus (Disgruntled)* |

- **Nuisances:** **whirlpool** (pulls toward its center), **reeds** (heavy drag, sluggish steering inside), **eddy** (shoves sideways).
- **Gag obstacles:** rare and absurd, but each behaves like an ordinary class so it reads instantly as a hazard. Starting set: upright piano (drifting, sour chord on hit, *Musical Instrument, Upright*), River Authority regulation buoy labelled "DO NOT STRIKE" (static, *Regulation Buoy (Struck)*), giant rubber duck about the size of the launch (drifting, squeaks on hit, *Waterfowl, Inflatable*).
- **Slapstick beats.** Each core hazard has one comic animation (e.g. hippo yawns, croc snaps at nothing, clipped log spins like a propeller, turtle slides off a rock, monkey dangles from a snag). Purely visual: never changes hitbox or timing.
- **Hard rules:**
  - **No damage without a tell.** Every moving or reactive obstacle warns before it can hurt, and the tell must stay readable at top scroll speed. Anything entering from the side tells on the water first. Static obstacles are their own tell.
  - **Forgiving hitboxes.** Obstacle hitboxes are smaller than their sprites; the launch's hitbox is its hull only (not plume, wake, or flag). A sprite overlap that misses the hitbox is a **close shave**, a feature.
  - **Banks never cost hull.** They stay soft walls; bank danger comes from hazards placed on them (snag).
  - **Obstacles ignore each other.** No physical interaction between obstacles; scripted slapstick beats are the only exception and have no gameplay effect.
- **One global catalog.** Zones choose which types appear and how often, and may reskin them; any zone-specific obstacles are decided in the zones work.
- **Rejected:** damaging banks, untelegraphed hazards, sprite-sized hitboxes, obstacle-to-obstacle physics, zone-exclusive catalogs.

Gag content, slapstick beats, and *Cause* wording are a starting set and may be rewritten during the build. Speeds, sizes, tell durations, and spawn rates are tuned during the build, not here.

## Art direction

Decided in [What is the art direction?](https://github.com/JimmySting/jungle-cruise-runner/issues/10), building on the [AI pixel-art research](https://github.com/JimmySting/jungle-cruise-runner/blob/research/ai-pixel-art/research/ai-pixel-art.md).

- **Native resolution: 180 px wide, 320–400 px tall.** Rendered at native size and scaled up by whole numbers only. Taller phones show more river ahead (more reaction time); no screen ever shows a wider river. Desktop shows a centred portrait column with side bars.
- **One locked palette of about 32 colours** for the whole game, taken from a free Lospec palette. Every asset uses only palette colours. Zones get their look from a subset or tint of the palette, never from new colours. The exact palette is picked during the build.
- **View: top-down 3/4.** Water and banks are flat; objects (animals, rocks, trees, gags) show a little of their front face so they read as what they are.
- **Scale:** 16 px tile grid. About 128 px of water between the banks, with each bank at least 16 px. The launch is about 16×24. Obstacles are 1–2 tiles in size; gag obstacles like the piano and rubber duck are about launch-sized. HUD text uses a small pixel font (5–8 px).
- **The *Probably Fine*:** a stubby wooden steam launch with a cream-and-red hull, striped canopy, tall brass smokestack putting out steam puffs, and a small pennant. Lovable but a little shabby (a patch, a dent, a slight lean). Bow points up-screen. No crew visible.
- **River and banks:** flat water in 2–3 colour bands with scrolling ripple marks (the ripples scroll and the water itself doesn't animate). Banks are autotiles with overhanging jungle foliage, and their edges can bend so the river winds. Zones reskin these through palette subset and tile swaps. No parallax.
- **Animation budget:** kept small. Launch: 2-frame bob; steam puffs are particles; hit flash and wobble are code effects. Obstacle loops 2–4 frames, tells 2–3 frames, slapstick beats 4–6 frames, water ripples 3 frames. **Rule: anything code can do (flash, shake, tint, bob, particles) is done in code, not drawn.**
- **Asset pipeline:** generate with the palette locked → snap to the pixel grid and match the palette if the generator's output drifts → **hand cleanup, required for every asset** → export a sprite sheet plus JSON atlas for Phaser. The required hand cleanup also strengthens the copyright claim to the art.
- **Budget: $0.** The game ships only art made at no cost.
- **Still open:** which generator to use (Claude writing sprites as code, PixelLab free trial, or Retro Diffusion free balance) and which free pixel editor to use for cleanup. Each has its own ticket.
- **Rejected:** fixed 16:9 with bars and larger native resolutions (more art, less chunky), a palette per zone and no fixed palette (inconsistent AI output), straight-down view (animals read as blobs), parallax, paid tools (Aseprite included).

Exact palette, sprite sizes, and frame counts may be tuned during the build.
