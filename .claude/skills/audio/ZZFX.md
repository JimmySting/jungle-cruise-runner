# ZzFX reference

The vendored synth is `src/game/vendor/zzfx.js` (ZzFX 1.4.0); `ZZFX.buildSamples` is the source of truth for everything below. The entries already in `SFX` in `src/game/sfx.ts` are worked examples: start a new sound from the nearest one.

## Parameters

An array is positional: slot _n_ is always the same parameter. A hole or `undefined` takes the default, and trailing defaults can be dropped.

| #   | Name          | Default | Meaning                                                                          |
| --- | ------------- | ------- | -------------------------------------------------------------------------------- |
| 0   | volume        | 1       | Gain. The drafts in `sfx.ts` sit between 0.6 and 1.3.                            |
| 1   | randomness    | 0.05    | Random pitch spread per play, as a fraction. Keeps repeats from sounding canned. |
| 2   | frequency     | 220     | Start pitch, Hz.                                                                 |
| 3   | attack        | 0       | Seconds to full volume. 0 still gets a few samples, so no click.                 |
| 4   | sustain       | 0       | Seconds held at sustainVolume.                                                   |
| 5   | release       | 0.1     | Seconds to fade out.                                                             |
| 6   | shape         | 0       | 0 sine, 1 triangle, 2 saw, 3 tan, 4 noise, 5 square.                             |
| 7   | shapeCurve    | 1       | Exponent that sharpens or softens the wave. On shape 5, the duty cycle.          |
| 8   | slide         | 0       | Pitch slide speed; negative falls, positive rises.                               |
| 9   | deltaSlide    | 0       | Change in slide over time (curves the slide).                                    |
| 10  | pitchJump     | 0       | Hz added once, after pitchJumpTime.                                              |
| 11  | pitchJumpTime | 0       | Seconds before the jump.                                                         |
| 12  | repeatTime    | 0       | Seconds between resets of pitch and slide (repeats a chirp within one sound).    |
| 13  | noise         | 0       | Jitter added to the wave's phase; grit on any shape.                             |
| 14  | modulation    | 0       | Frequency-modulation rate, Hz. Small values warble, large ones ring.             |
| 15  | bitCrush      | 0       | Sample-and-hold every `bitCrush × 100` samples. Higher is crunchier.             |
| 16  | delay         | 0       | Echo time, seconds. Also lengthens the sound by that much.                       |
| 17  | sustainVolume | 1       | Level held during sustain, 0–1.                                                  |
| 18  | decay         | 0       | Seconds from full volume down to sustainVolume, after attack.                    |
| 19  | tremolo       | 0       | Volume wobble depth, 0–1.                                                        |
| 20  | filter        | 0       | Biquad cutoff, Hz. Sign picks the type (see gotchas).                            |

Length is attack + decay + sustain + release + delay.

## Gotchas

- **Filter sign:** positive `filter` is high-pass, negative is low-pass. A muffled thud wants a negative filter.
- **Shape 5 is square** with duty cycle `shapeCurve / 2`: 1 gives 50 %, 0.5 gives 25 %, 0.25 gives 12.5 %, the NES pulse widths. On shape 4 (noise), shapeCurve does nothing.
- **repeatTime re-arms pitchJump,** and the jump carries into the next repeat's start pitch, so the pitch climbs on every repeat. For identical repeats, leave pitchJump at 0.
- **Tremolo needs repeatTime:** its wobble rate is the repeat period. With repeatTime 0, tremolo is silent.

## Designer links

`pnpm sfx:links` prints one `killedbyapixel.github.io/ZzFX/#sound=…&name=…` link per entry in `SFX`, built by `sfxLink` in `scripts/audio.ts`. The link leaves defaults blank and drops trailing ones, the same as the designer's own Share button, so a pasted-back array may come with holes where the draft had explicit defaults. Both mean the same sound.
