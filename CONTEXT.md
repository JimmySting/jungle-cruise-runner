# Jungle river runner — game spec

High-level spec, built up one wayfinder decision at a time. Terms are defined in [GLOSSARY.md](GLOSSARY.md); hard-to-reverse trade-offs live in [docs/adr/](docs/adr/).

## Movement

Decided in [How should the boat move and feel?](https://github.com/JimmySting/jungle-cruise-runner/issues/5) after play-testing a [throwaway prototype](https://github.com/JimmySting/jungle-cruise-runner/blob/prototype/boat-movement/prototypes/boat-movement.PROTOTYPE.html) (variant 3, "free drifty").

- **Free 2D steering inside the banks.** No lanes. The boat can sit anywhere on the water between the two banks.
- **Momentum and drift.** Steering accelerates the boat; drag bleeds speed off when input stops. The boat feels like a heavy steam launch, not a cursor: it overshoots a little and needs steering ahead of time.
- **The current pushes the boat down-screen.** With no input the boat drifts toward the bottom of the screen. Holding up fights the current to move higher on screen (more time to react to what's coming); down lets the current carry it.
- **Up/down moves the boat on screen; it is not a throttle.** Scroll speed is set by the game, not the player. Difficulty raises it over a run (see [Zones and difficulty](#zones-and-difficulty)).
- **Banks are soft walls.** Hitting a bank stops the boat and bounces it back a little. Whether bank contact also costs hull health is left to the obstacle catalog.
- **Rejected:** lanes (too stiff for a steamboat on a winding river), steering with no momentum (feels like a cursor), throttle (makes scroll speed a player choice, which tangles the score and difficulty model).

Tuning values (acceleration, drag, current strength, top speed) are decided during the build, not here.

## Tone and identity

Decided in [What is the game's tone, identity, and how does wit show up?](https://github.com/JimmySting/jungle-cruise-runner/issues/6).

- **Title: _Full Steam Astray_.** The launch is named the _**Probably Fine**_. Both are original; nothing borrowed from existing jungle-river properties.
- **No skipper (for early iterations).** There is no on-screen character delivering lines. The _Probably Fine_ is the hero; the world comments on it.
- **Voice: the River Authority.** A fussy, official, unseen bureaucracy that posts the bank signs and files the incident reports. Copy refers to the boat in the third person ("The _Probably Fine_ was, in the end, not."), never "you".
- **Humor priority: deadpan, then puns, then slapstick.** Deadpan understatement leads; puns live mostly in names (signs, zones, ranks); slapstick is carried by obstacle behavior and animation, not text.
- **Wit vehicles:**
  - **Incident reports** (game over): a stamped River Authority form with a _Cause:_ line naming the obstacle that dealt the final hit, a deadpan remark drawn from a pool for that obstacle type (generic fallback), and the run's distance rank.
  - **Bank signs**: rare ambient signs, plus signs at zone entries and distance milestones. Flavor only.
  - **Distance ranks**: an absurd naval ladder (e.g. "Bilge Apprentice" → "Admiral of Damp") awarded by distance thresholds, shown on the incident report.
  - **Title tagline**: a rotating deadpan line under the title on the title screen. No loading-screen jokes.
  - **Zone names** and **gag obstacle behaviors**: content decided in the zones and obstacle-catalog work, under these tone rules. Every gag must still read instantly as a hazard.
- **Freshness: shuffle-bag pools with cross-run memory.** Each pool (per obstacle type, per zone, taglines, signs) deals lines without repeats until exhausted, and lines already seen in earlier runs (remembered in localStorage) are dealt after unseen ones.
- **Hard rule: wit never blocks play.** No joke carries information needed to survive. Text may cross the river, but always see-through, so it never hides the water or anything on it and plainly reads as something to pass through (e.g. the zone name at each zone entry).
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
- **Quality and delivery:** ESLint + Prettier; Vitest on the core; a Playwright smoke test of the production build; CI on every PR; `main` deploys to GitHub Pages. Template telemetry removed.
- **Hosting:** GitHub Pages from this repo, deployed by a GitHub Actions workflow. No itch.io mirror for now.

## Obstacles

Decided in [What obstacles are in the river and how do they behave?](https://github.com/JimmySting/jungle-cruise-runner/issues/9).

- **Two kinds.** A **hazard** costs one hull on contact and is the only thing that can be named as the _Cause_. A **nuisance** deals no damage; it disrupts the drift model, which matters because it pushes the launch into hazards.
- **Read at a glance.** Nuisances are always part of the water surface (swirls, ripples, plants growing from the water). Hazards are always solid things on or above the water. Gag obstacles are solid, so always hazards. The one exception is the **repair crate** (see [Pickups](#pickups)), which is solid but carries a visual signature no obstacle may use.
- **Four behavior classes.** Every obstacle has exactly one:
  - **Static**: fixed to the riverbed, scrolls with the river.
  - **Drifting**: carried by the current, so comes down-screen faster than the scroll.
  - **Patrolling**: follows its own path regardless of the launch.
  - **Reactive**: responds to the launch's nearness or position. Most slapstick lives here.
- **Core hazards:**

  | Hazard                              | Class                                                   | Tell                               | _Cause_                          |
  | ----------------------------------- | ------------------------------------------------------- | ---------------------------------- | -------------------------------- |
  | Rock                                | static                                                  | visible from the top of the screen | _Unscheduled Geological Contact_ |
  | Snag (dead tree leaning off a bank) | static                                                  | visible from the top of the screen | _Arboreal Obstruction_           |
  | Log                                 | drifting (slow spin, slight sideways slide)             | visible upstream                   | _Floating Timber (Unlicensed)_   |
  | Crocodile                           | patrolling (crosses the river from a bank)              | eyes + V-ripple leaving the bank   | _Reptile, Crossing_              |
  | Hippo                               | reactive (submerged; surfaces when the launch lines up) | bubbles where it will rise         | _Hippopotamus (Disgruntled)_     |

- **Nuisances:** **whirlpool** (pulls toward its center), **reeds** (heavy drag, sluggish steering inside), **eddy** (shoves sideways).
- **Gag obstacles:** rare and absurd, but each behaves like an ordinary class so it reads instantly as a hazard. Starting set: upright piano (drifting, sour chord on hit, _Musical Instrument, Upright_), River Authority regulation buoy labelled "DO NOT STRIKE" (static, _Regulation Buoy (Struck)_), giant rubber duck about the size of the launch (drifting, squeaks on hit, _Waterfowl, Inflatable_).
- **Slapstick beats.** Each core hazard has one comic animation (e.g. hippo yawns, croc snaps at nothing, clipped log spins like a propeller, turtle slides off a rock, monkey dangles from a snag). Purely visual: never changes hitbox or timing.
- **Hard rules:**
  - **No damage without a tell.** Every moving or reactive obstacle warns before it can hurt, and the tell must stay readable at top scroll speed. Anything entering from the side tells on the water first. Static obstacles are their own tell.
  - **Forgiving hitboxes.** Obstacle hitboxes are smaller than their sprites; the launch's hitbox is its hull only (not plume, wake, or flag). A sprite overlap that misses the hitbox is a **close shave**, a feature.
  - **Banks never cost hull.** They stay soft walls; bank danger comes from hazards placed on them (snag).
  - **Obstacles ignore each other.** No physical interaction between obstacles; scripted slapstick beats are the only exception and have no gameplay effect.
- **One global catalog.** Zones choose which types appear and how often, and may reskin them; any zone-specific obstacles are decided in the zones work.
- **Rejected:** damaging banks, untelegraphed hazards, sprite-sized hitboxes, obstacle-to-obstacle physics, zone-exclusive catalogs.

Gag content, slapstick beats, and _Cause_ wording are a starting set and may be rewritten during the build. Speeds, sizes, tell durations, and spawn rates are tuned during the build, not here.

## Art direction

Decided in [What is the art direction?](https://github.com/JimmySting/jungle-cruise-runner/issues/10), building on the [AI pixel-art research](https://github.com/JimmySting/jungle-cruise-runner/blob/research/ai-pixel-art/research/ai-pixel-art.md).

- **Native resolution: 180 px wide, 320–400 px tall.** Rendered at native size and scaled up by whole numbers only. Taller phones show more river ahead (more reaction time); no screen ever shows a wider river. Desktop shows a centred portrait column with side bars.
- **One locked palette of about 32 colours** for the whole game, taken from a free Lospec palette. Every asset uses only palette colours. Zones get their look from a subset or tint of the palette, never from new colours. The exact palette is picked during the build.
- **View: top-down 3/4.** Water and banks are flat; objects (animals, rocks, trees, gags) show a little of their front face so they read as what they are.
- **Scale:** 16 px tile grid. About 128 px of water between the banks, with each bank at least 16 px. The launch is about 16×24. Obstacles are 1–2 tiles in size; gag obstacles like the piano and rubber duck are about launch-sized. HUD text uses a small pixel font (5–8 px).
- **The _Probably Fine_:** a stubby wooden steam launch with a cream-and-dark-red hull, a bright red-and-cream canopy striped across the boat (the darker hull keeps the two apart), an upright brass smokestack putting out steam puffs, and a small pennant on a staff in the foredeck. Lovable but a little shabby (a patch, a dent); the lean is saved for the 1-hull damage state. Bow points up-screen. No crew visible.
- **River and banks:** flat water in 2–3 colour bands with scrolling ripple marks (the ripples scroll and the water itself doesn't animate). Banks are autotiles with overhanging jungle foliage, and their edges can bend so the river winds. Zones reskin these through palette subset and tile swaps. No parallax.
- **Animation budget:** kept small. Launch: one frame, bobbed 1 px in code; steam puffs are particles; hit flash and wobble are code effects. Obstacle loops 2–4 frames, tells 2–3 frames, slapstick beats 4–6 frames, water ripples 3 frames. **Rule: anything code can do (flash, shake, tint, bob, particles) is done in code, not drawn.**
- **Art source: Claude writes every sprite as a sprite grid.** Each sprite is a text grid with one character per pixel, and each character maps to a palette colour (`.` is transparent). A script renders the grids to PNGs. This was chosen in [Which free pixel-art generator looks good enough?](https://github.com/JimmySting/jungle-cruise-runner/issues/14) over PixelLab and Retro Diffusion. Sprite grids stay on the palette and at exact size by construction, cost nothing, and are easy to edit and review as text.
- **Extra frames** (tells, slapstick beats) are written as grids too, by hand, reusing the base sprite's own pixels and colours. Example: the hippo's bubbles → peek → full-head tell. A script that derives them is deferred until hand-written frames drift from their base sprite.
- **Asset pipeline:** Claude writes the sprite grid → a script renders an upscaled preview → **hand cleanup, required for every asset**, done by editing the grid text against the preview → the build renders every grid into a sprite sheet plus JSON atlas for Phaser. The grid is the only source of truth; rendered PNGs and the atlas are build output and never committed ([ADR 0003](docs/adr/0003-sprite-grids-built-into-atlas.md)). The required hand cleanup also strengthens the copyright claim to the art. No grid-snapping or palette-matching step is needed.
- **Character map:** one fixed character per palette colour, shared by every grid (no per-sprite legends). The repair crate's reserved accent is chosen with the palette, and the renderer rejects it in any other sprite.
- **Budget: $0.** The game ships only art made at no cost.
- **Cleanup editor: none for now.** Cleanup edits the grid text directly. A free editor such as Pixelorama or LibreSprite ([editor research](https://github.com/JimmySting/jungle-cruise-runner/blob/research/free-pixel-editor/research/free-pixel-editor.md)) is added only if text cleanup proves painful, and only in a way that keeps the grid the source of truth.
- **Font:** a free-licensed (OFL or CC0) pixel bitmap font at 5–8 px, tinted to palette colours, with its licence committed beside it. A TTF would blur at native resolution.
- **Rejected:** fixed 16:9 with bars and larger native resolutions (more art, less chunky), a palette per zone and no fixed palette (inconsistent AI output), straight-down view (animals read as blobs), parallax, paid tools (Aseprite included). As art sources: PixelLab (better shading, but every output was off-palette at 32–58 colours, the wrong size, single-frame only, and meant picking 1 sprite from each 64-cell sheet), Retro Diffusion (output rejected outright), and the third-party `game-assets` skill (built around real-person caricatures, downloaded logos and memes, and 3× texture scaling).

Exact palette, sprite sizes, and frame counts may be tuned during the build.

## Audio direction

Decided in [What is the audio direction?](https://github.com/JimmySting/jungle-cruise-runner/issues/11), building on the [AI 8-bit audio research](https://github.com/JimmySting/jungle-cruise-runner/blob/research/ai-8bit-audio/research/ai-8bit-audio.md).

- **Budget: $0, same as the art.** Nothing from Suno or ElevenLabs ships. Their free tiers are non-commercial and a public portfolio game is a grey area, so their output may be used only for sketches and reference.
- **Music style: real chip voices playing jaunty 1950s-adventure tunes.** Only NES-like voices: two square waves, one triangle, one noise. The tunes are bouncy and slightly pompous, a steam calliope crossed with exotica, with marching bass, marimba-like arpeggios and brass-band fanfares played straight. The deadpan joke is music that is very sure of itself while the boat is merely _Probably Fine_. Not lo-fi chill, not tense action music.
- **Track plan:**
  - **Title theme**, looping.
  - **Run loop**: one track of about 60–90 s, long enough that repeats don't grate.
  - **Incident-report sting**: short, ending in a deflating "wah-wah", then silence or a quiet loop.
  - **Zone-entry jingle**: a 2–3 s flourish over the run loop.
  - Fixed tempo; the music never speeds up or intensifies with difficulty.
- **SFX scope (categories; the exact list is written during the build):**
  - **Launch:** engine chug loop, steam whistle, hit crunch, bank bump, sinking.
  - **Hazards:** an optional sound on the tell (hippo bubbles, croc splash) and a sound on hit.
  - **Nuisances:** subtle sounds while in a whirlpool or reeds.
  - **Gags:** as in the obstacle catalog (sour piano chord, duck squeak).
  - **World:** zone entry, passing a bank sign, reaching a rank threshold or new high score.
  - **UI:** menu blip, the incident report's rubber stamp.
  - No ambient jungle bed for now.
- **Hard rule: audio only reinforces.** No sound carries information needed to survive; everything audible is also visible. A muted player loses nothing.
- **Pipeline** (proven by [Can Claude-drafted ZzFX + BeepBox audio be polished by a beginner into something good enough?](https://github.com/JimmySting/jungle-cruise-runner/issues/16)):
  - **SFX: Claude drafts, human polishes.** Claude writes ZzFX parameter arrays and hands each over as a ZzFX designer share link (`#sound=…&name=…`), which opens straight into the designer. The human tweaks sliders there. Drafts land close; a few minutes of tweaking improves them. Sounds render at runtime, so there are no SFX audio files.
  - **Music: Claude composes, human directs by ear.** Claude writes songs with a generator script that outputs BeepBox JSON and turns it into a `beepbox.co/#…` link. The human listens, gives feedback in plain words ("bouncier", "bar 3 too busy"), and Claude revises until it's right. The human never hand-edits in BeepBox (hand-editing was the wall in the test); they only play the song and export WAV. A local script (ffmpeg) encodes the WAV to Opus/WebM with an MP3 fallback; the encoded files are committed and the WAVs are not, so CI never needs ffmpeg. Loops play from the decoded buffer with explicit loop points, so they have no seam.
  - **Sounds the synth can't do** (hippo grunt, possibly the steam whistle): try ZzFX first, then fall back to free CC0 samples (e.g. Freesound), bit-crushed to fit.
  - **A human shapes every sound.** SFX are hand-tweaked; music is human-directed and human-approved. That human layer is what makes the audio ownable.
- **Mute and volume:**
  - The first tap or key press on the title screen unlocks audio (browsers block it before a gesture).
  - Separate **Music** and **SFX** on/off toggles, saved in localStorage, both on by default. No volume sliders.
  - `M` toggles mute on desktop.
  - On iOS, the audio session is set to "ambient", so the ringer switch mutes the game and the game doesn't stop the player's own music or podcast.
  - Audio pauses while the tab is hidden.
- **Rejected:** paid AI music/SFX tiers, shipping free-tier AI output, lo-fi or tense-action music, a track per zone (deferred to the MVP cut), music that speeds up with difficulty, Furnace (desktop GPL tracker, heavier than needed), ZzFXM for music (too limiting to compose in), self-hosting Stable Audio Open (setup cost), an ambient jungle bed, volume sliders, sound-only tells, hand-editing music in BeepBox (too steep for a beginner).

Melodies, the exact SFX list, ZzFX parameters, and loop lengths are made during the build, not here.

## Zones and difficulty

Decided in [Which zones does the river pass through, and how does difficulty ramp?](https://github.com/JimmySting/jungle-cruise-runner/issues/12).

- **Difficulty and zones are separate.** A single global **difficulty curve**, driven by distance, decides _how much and how fast_. Zones decide only _what_: the look, which obstacles they lean on, and their set pieces. A zone seen for the second time in a run is harder than the first time.
- **What ramps, in order, each up to a cap:**
  1. **Scroll speed**, capped at the fastest speed where every tell stays readable.
  2. **Density**: more obstacles per 100 m of river. Measured along the river, not per screen, so taller phones that see further ahead don't get a harder river.
  3. **Mix**: moving and reactive types, gag obstacles, and harder set pieces become more common. The catalog unlocks over distance: the early river is mostly static obstacles, and reactive ones like the hippo arrive later.

  Runs end because the player makes mistakes, never because the game becomes impossible.

- **Rotation.** Every run starts in the **opener**. After that, the remaining zones are dealt from a shuffle-bag, so none repeats until all have been seen, and a refilled bag never starts with the zone just dealt, so every boundary changes the zone. Every zone lasts the same fixed distance, so bank signs can count down to the next one.
- **Placement: set pieces plus filler.** Each zone has a pool of hand-made **set pieces**, short arrangements such as a whirlpool beside a rock, or a gap between snags with a log coming down. The difficulty curve sets how often they appear. Lone **filler** obstacles go between them. Hard rules for both:
  - **There is always a way through.** At all times at least one gap is wide enough for the launch to pass, allowing for its drift.
  - **Nuisances may push the launch toward a hazard, never so the hit can't be avoided.** The player can always steer out before contact.
  - **Nuisances never overlap each other.**
- **No zone-only obstacle types.** Zones **reskin** catalog obstacles. A reskin keeps its obstacle's behaviour and hitbox rules and may get its own _Cause_ wording (e.g. _Antiquity, Collapsed_). Gag obstacles can turn up rarely in any zone.
- **Transitions.** Each zone entry has a **breather** (a stretch with no obstacles, where the player feels the speed step up), a zone-entry bank sign with the zone-entry jingle, and banks and palette that blend over a few tiles instead of cutting hard.
- **River width is the same in every zone.** Snags and set pieces do the narrowing.
- **Zones are invented rivers that only draw on real regions.** Signature elements of Disney's Jungle Cruise are banned: no hippo pool, no "backside of water", no tiger-guarded temple, no trading-post gags, no safari camp.
- **Starting zones:**

  | Zone                   | Name                                        | Leans on                              | Look and reskins                                                                                                                                                                                                                                   |
  | ---------------------- | ------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Opener                 | _Brochure Waters_                           | rocks, logs, a few snags              | wide, lazy river                                                                                                                                                                                                                                   |
  | Amazon-flavoured       | _The Amazingly Damp_                        | hippos; also snags, reeds, logs       | deep jungle; strangler-fig snags, giant lily pads as reeds. A River Authority sign admits the hippos are "NOT NATIVE. PRESENT ANYWAY."                                                                                                             |
  | Nile-flavoured         | _The Nil_ ("not to be confused with")       | crocodiles; also reeds, rocks         | Egyptian references; papyrus reeds, sunken obelisk (snag), sandstone blocks (rock)                                                                                                                                                                 |
  | Mekong-flavoured ruins | _Ruins of Somewhere Important (Unverified)_ | whirlpools; also rocks, snags, eddies | mysterious; broken columns (rock), toppled stone heads (snag)                                                                                                                                                                                      |
  | Night                  | _After Hours_                               | an even mix of everything             | an exotica lagoon: tiki torches on the banks (scenery only), fireflies as particles, stars reflected in the water. **Cosmetic only**: a darker palette subset, hazards stay at full contrast, and nothing limits how far ahead the player can see. |

- **Rejected:** zones as difficulty steps, a fixed zone loop, fully random rotation, zones that grow longer or vary in length, a fully random spawner for each obstacle type, zone-only obstacle types, limited vision at night (lantern cone), zones that narrow the river, Night as an overlay on other zones, naming the real rivers outright.

Zone names, set-piece designs, reskin details and sign copy are a starting set, written during the build. Zone length, curve shape, caps and spawn rates are tuned during the build, not here.

## Game flow and HUD

Decided in [What are the game flow screens and HUD?](https://github.com/JimmySting/jungle-cruise-runner/issues/15).

- **Three screens: Title, Run, Incident report.** No pause, no settings screen, no how-to-play screen.
- **Title screen:** _Full Steam Astray_, the rotating tagline, the high score (if one exists), the Music and SFX toggles, and the _Probably Fine_ idling on calm water.
- **One gesture starts everything.** The first tap or key press on the title unlocks audio and starts the run. A tap on a toggle only changes the toggle.
- **Title → Run in place.** The title fades out, the launch is already on the water, and the scroll ramps up through the opener's breather. No countdown; the breather is the warm-up.
- **First-run hint.** On the first run only (remembered in localStorage), a one-line control hint fades in during the breather: "DRAG TO STEER" on touch, "ARROWS / WASD" on keyboard. It is remembered as seen only once it has faded out; a hold or sink before then shows it again next run.
  - **Bottom-edge exception:** too wide for a bank slot, so it sits centred on the bottom edge, over the water in the thumb margin below the Reach, where the launch can never be. Like the NEW RECORD flash, it is never over the Reach.
- **Hold, not pause.** There is no player pause. When the tab is hidden or the window loses focus, the run **holds**: the world freezes and shows "TAP TO CONTINUE" (any key on desktop). It never resumes by itself; the first input after return resumes play. A phone turned to landscape holds the same way behind a River Authority "TURN ME UPRIGHT" overlay, until it is back in portrait. Desktop has no orientation check.
- **Run → Incident report.** After the third hit, a short sinking beat plays: the _Probably Fine_ tilts and sinks with bubbles (code effects), the scroll slows to a stop, and the incident-report sting plays. Input is locked during the beat. Then the report slides up and gets its rubber stamp.
- **Incident report contents:** the _Cause_, the deadpan remark, distance, rank, high score with a "NEW RECORD" stamp when beaten, the Music and SFX toggles, and two actions: **Again** and **Title**. Nothing else (no close shaves, zones reached or time survived).
- **Tight restart loop.** After a short input lockout so the report can't be skipped by accident, one tap or Space/Enter on **Again** starts a new run in place, the same way Title → Run does. Players never go back through the title screen to retry.
- **Mute:** `M` toggles mute on desktop at any time, mid-run included. Otherwise the toggles live on the Title and Incident report.
- **HUD:** a thin top strip that sits only over the bank columns, never over the 128 px of water. The one exception is the NEW RECORD flash (below).
  - **Left bank:** hull as 3 small lifebuoy pips.
  - **Right bank:** current distance in whole metres, no space ("1240m"), right-aligned in Galmuri7.
  - **Past 9,999 m** the "m" is dropped ("12400"), so the 26 px right-bank slot fits up to 99,999. The incident report always shows the unit.
  - No high score during the run; a one-time "NEW RECORD" flash shows when it is passed. The bottom of the screen stays clear for the thumb.
  - **NEW RECORD exception:** the flash is too wide for a 26 px bank slot (46 px in Galmuri7), so it blinks for about 1.5 s centred in the top strip, over the water above the Reach, where the launch can never be. Playtesting at the M2 scroll speed found it not distracting. Revisit once scroll speed and obstacle density ramp up ([#88](https://github.com/JimmySting/jungle-cruise-runner/issues/88)).
- **Rejected:** a pause feature (with its overlay, countdown resume and pause button), resuming instantly after the tab returns, ending the run when the tab is hidden, playing letterboxed in landscape, a separate tap-to-enable-sound step, a countdown before each run, a high score in the in-run HUD, a bottom HUD strip, extra stats on the report, joke distance units.

Lockout and beat durations, HUD sizes and hint wording are tuned during the build, not here.

## Damage feedback

Decided in [How does a hit read, and what happens to the launch and obstacle after it?](https://github.com/JimmySting/jungle-cruise-runner/issues/17) after play-testing a [throwaway prototype](https://github.com/JimmySting/jungle-cruise-runner/blob/prototype/damage-feedback/prototypes/damage-feedback.PROTOTYPE.html) of five presets ("Slap" chosen).

- **A hit is loud and quick.** On contact with a hazard: a short hitstop (the world freezes for a moment), a small screen shake, a white flash on the launch, and a burst of spray where they touched. All code effects, nothing drawn.
- **The launch bounces off.** It is knocked back away from the hazard and keeps full steering. Momentum and drift carry the knockback, so a bounce can push it into a bank (harmless) or a nuisance.
- **Grace period.** After a hit the launch blinks for about a second and can't take another hit. Then it is fair game again.
- **The hazard is spent.** A hazard that has hit the launch can never deal damage again, so one obstacle never costs two hull. It leaves through its **hit reaction**, a comic exit in character: the rock cracks and stays as harmless scenery, the log spins away like a propeller, the crocodile snaps at nothing and dives. Every hazard and gag obstacle gets one. Hit reactions are separate from slapstick beats (which play whether or not the launch is hit) and follow the same rule: purely visual after the hazard is spent.
- **Damage states on the launch.** The _Probably Fine_ shows its hull: at 2 hull a fresh patch and grey puffs from the stack; at 1 hull dents, a slight lean and a trail of black smoke. Patches and dents are small sprite overlays; smoke and lean are code.
- **HUD pip pops.** The lost lifebuoy pip pops off the HUD and falls away.
- **Third hit** goes straight into the sinking beat from [Game flow and HUD](#game-flow-and-hud); no grace period, no knockback.
- **Rejected:** passing through hazards (a live hazard could hit twice once the grace period ended), a spin-out that locks steering (takes control away in a game about steering), a red tint over the whole screen, a see-through launch in place of blinking, hazards that stay live after a hit, hazards that only wobble when spent (less funny than a proper exit).

Hitstop length, shake strength, knockback speed, grace length, and each hit reaction's frames are tuned during the build, not here.

## Pickups

Decided in [Do pickups or power-ups join the game, and what do they do?](https://github.com/JimmySting/jungle-cruise-runner/issues/18).

- **One pickup only: the repair crate.** A floating crate stencilled "SPARES (ASSORTED)", a River Authority supply drop that has gone astray. It is not an obstacle: it never costs hull and is never a _Cause_.
- **Score stays distance only.** Nothing on the river adds points. No timed power-ups.
- **Collecting restores 1 hull, never above 3.** The lost lifebuoy pip pops back onto the HUD (the reverse of the pop-off), the damage state steps back one level, and a short chime, a splinter burst and a lime heal glow play (code effects): the launch pulses lime and the restored pip glows in a fading halo. No grace period, no score change.
- **It drifts.** It is carried by the current, like a drifting obstacle, so it comes down-screen a little faster than the scroll. If it is missed, it drifts off-screen and is gone.
- **Its own signature.** A slow bob, a periodic code glint, and a palette accent reserved for it. Its lid is painted in that accent and carries a red-and-white lifebuoy, the same as the HUD's hull pips, so it reads as a hull point to fetch rather than a box to avoid. No hazard or gag obstacle may use the glint or that accent, so a solid thing on the water is a hazard unless it carries all three.
- **Spawning.** Only while hull is below 3, rarely, with a minimum distance between crates, and never in a breather.
- **Placement.** Placed like filler, and may sit near hazards so that fetching it is a risk. Hard rules: it is never reachable only by taking an unavoidable hit, and it never sits inside a nuisance. Skipping it is always safe.
- **Edge cases follow existing rules.** Obstacles ignore it. It works during the grace period. The third hit starts the sinking beat with input locked, so no crate can save the launch then.
- **Voice.** The wit lives in the stencil and an occasional bank sign (e.g. "SPARES DISPENSED: 1. PAPERWORK PENDING."). The incident report is unchanged.
- **Rejected:** score collectibles (they would make the score mean two things and reopen the HUD and report), timed power-ups such as a shield, slow-mo, magnet or boost (they clash with the game setting scroll speed and the HUD has no room for timers), repairs on a fixed schedule (no choice involved), crates that spawn at full hull (wasted). A floating lifebuoy was liked as an alternative look and may be revisited; the crate comes first.

- **Grey-box exceptions (M3, [#121](https://github.com/JimmySting/jungle-cruise-runner/issues/121)):** the chime waits for the MVP SFX ([#28](https://github.com/JimmySting/jungle-cruise-runner/issues/28)); the pip "pops back" by showing a pixel bigger in its halo for a moment, not yet as the reverse of the pop-off's fall. Revisit with the art and audio passes.

Rarity, spacing, glint timing and the accent colour are tuned during the build, not here.

## MVP cut

Decided in [What is the MVP cut?](https://github.com/JimmySting/jungle-cruise-runner/issues/20). The sections above stay the full spec; this section only says what ships in the **MVP**, the first playable release. Everything deferred stays specified and in scope for later releases; nothing here is rejected.

- **In:**
  - **Zones:** three — _Brochure Waters_ (opener), _The Amazingly Damp_, _The Nil_. Rotation, breathers, blend transitions and zone-entry signs all run.
  - **Zone looks** from palette subset and bank tiles only. Every obstacle uses its base sprite.
  - **Obstacles:** all five core hazards (rock, snag, log, crocodile, hippo) and all three nuisances (whirlpool, reeds, eddy).
  - **Gag obstacles:** one, the giant rubber duck.
  - **Hit reactions** for every hazard and the duck, kept minimal (a few frames or code effects).
  - **Placement:** a small pool of hand-made set pieces per zone, plus filler.
  - **Damage feedback:** the full "Slap" package (hitstop, shake, flash, spray, knockback, grace blink, pip pop) and both damage states.
  - **Pickups:** the repair crate.
  - **River Authority:** the full incident report (_Cause_, deadpan remark pools, rank ladder), the rotating tagline, zone-entry bank signs, and shuffle-bag pools with cross-run memory.
  - **Music:** title theme, one run loop, incident-report sting, zone-entry jingle.
  - **SFX:** launch, hazard hits, the duck squeak, world (zone entry, rank threshold, new high score), UI (blip, stamp) and the crate chime.
  - **Flow:** all of [Game flow and HUD](#game-flow-and-hud), including hold, the first-run hint and the local high score.
- **Deferred:**
  - Zones _Ruins of Somewhere Important (Unverified)_ and _After Hours_.
  - Obstacle reskins and reskin _Cause_ wording.
  - Gag obstacles upright piano and regulation buoy.
  - Slapstick beats.
  - Ambient bank signs, distance-milestone signs and the crate's bank sign.
  - Optional tell sounds and nuisance sounds.
  - A placement validator that proves there is always a way through. The MVP keeps the placement rules true by how the river is laid out, and each set piece is checked by playing it at top scroll speed.
  - Per-zone music or music layers.
  - Already deferred elsewhere: a visible skipper, the floating-lifebuoy look for the repair crate.
- **Done bar.** The MVP has shipped when it is deployed to GitHub Pages and a full run → incident report → Again loop plays on iOS Safari, Android Chrome and desktop Chrome and Firefox, with the local high score and first-run hint working.
