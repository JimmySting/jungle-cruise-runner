---
name: audio
description: Making the game's sound. Use when drafting or tweaking a sound effect (ZzFX), or composing, revising or encoding a music track (BeepBox).
---

# Audio

Every sound in the game comes from one of two pipelines. Claude drafts, a human shapes by ear, and the repo keeps the source that rebuilds it:

- **SFX**: named ZzFX parameter arrays in `src/game/sfx.ts`, rendered at runtime. No audio files.
- **Music**: one generator per track in `music/<track>/generate.ts`, emitting BeepBox JSON (`song.json`), encoded once approved into `src/assets/audio/`.

Playing sounds in game (engine, mute toggles) belongs to M2 and the `phaser-audio-and-sound` skill, not here.

## Style rules

Every sound, both pipelines. The reasons live in `CONTEXT.md`, Audio direction.

- **Audio only reinforces.** Everything audible is also visible, so a muted player loses nothing. Each sound pairs with something on screen (a tell sound with its visual tell, a hit sound with the hit reaction).
- **NES-like voices only.** Music uses at most two pulse channels, one triangle and one noise. SFX stay in the same chip register: blips, crunches, noise bursts, pitch slides.
- **Jaunty 1950s adventure.** Bouncy and slightly pompous: steam calliope crossed with exotica, marching bass, marimba-like arpeggios, brass-band fanfares played straight. The music is very sure of itself; the boat is merely _Probably Fine_.
- **Fixed tempo.** One tempo per track, held for the whole track. Difficulty never changes the music.
- **Comic, never alarming.** A hit is a splintery crunch, not an explosion; a bank bump is a harmless thud.

## SFX loop

Reference: [`ZZFX.md`](ZZFX.md) (parameter order, ranges, gotchas). Read it before writing or changing an array.

1. **Brief.** Add or edit the entry in `SFX` in `src/game/sfx.ts`: a camelCase name and a one-line doc comment saying what the sound should feel like. The comment is the brief the human tweaks against.
2. **Draft.** Write the parameter array.
3. **Hand over.** Run `pnpm sfx:links` and give the human the link for each sound you touched. It opens the sound in the ZzFX designer, named.
4. **Paste back.** The human tweaks sliders, then pastes the designer's array to you. Replace the entry's array with it value for value (holes are fine: a hole means the default). Keep the doc comment, updated if the sound's character changed.

Done when the human has said the sound is good. A draft they have not heard is still a draft.

## Music loop

Reference: [`BEEPBOX.md`](BEEPBOX.md) (song JSON format, pitch numbers, voices, gotchas). Read it before writing or changing a generator.

1. **Generate.** Each track is a folder in `music/`, named for the file the game loads (`run-loop`, `title`, …). Start a new track by copying `music/run-loop/generate.ts`. Edit the generator; `song.json` is its output. Run `node music/<track>/generate.ts`: it rewrites `song.json` and prints a `beepbox.co/#…` link.
2. **Listen.** Give the human the link and a bar-by-bar note of what changed since the last link.
3. **Direct by ear.** The human answers in plain words ("bouncier", "bar 3 too busy"). Translate each into a generator change, rerun, and hand over the new link. The human only listens, so every change goes through the generator.
4. **Export (human).** Once approved, the human exports a WAV from BeepBox (File > Export Song > .wav): from bar 1, with the intro, one loop, no outro. They save it as `music/wav/<track>.wav` (gitignored).
5. **Encode (local).** Run `pnpm audio:encode <track>`. It needs ffmpeg (`brew install ffmpeg`) and writes `src/assets/audio/<track>.webm`, `.mp3` and `.loop.json`, the loop points computed from `song.json`. Commit those three plus the generator and `song.json`.

The loop ends at step 3 only when the human approves the song in so many words. Re-encode whenever `song.json` changes after an export, or the committed audio and loop points drift from the source.

### Track plan

| Track                 | Shape                                                               |
| --------------------- | ------------------------------------------------------------------- |
| Title theme           | Loops.                                                              |
| Run loop              | One loop of about 60–90 s, so repeats don't grate.                  |
| Incident-report sting | Short, ends in a deflating "wah-wah", then silence or a quiet loop. |
| Zone-entry jingle     | A 2–3 s flourish played over the run loop.                          |

## Sounds the synth can't do

Some sounds may defeat ZzFX (hippo grunt, possibly the steam whistle). Try ZzFX first, with the human tweaking. If it still falls short, the fallback is a free **CC0 sample** (for example from Freesound), bit-crushed to fit the chip register. Its tooling (bit-crushing, attribution) waits for M4b ([#28](https://github.com/JimmySting/jungle-cruise-runner/issues/28)), so for now record the sound as a fallback candidate in the issue or PR and keep the best ZzFX draft in `sfx.ts`. Keep sample files out of the repo until that tooling lands.
