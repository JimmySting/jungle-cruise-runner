# BeepBox reference

A track's generator builds one BeepBox JSON song object and ends with `emitSong(import.meta.dirname, song)` from `scripts/audio.ts`, which writes `song.json` and prints the listen link. `beepboxLink` makes that link by loading the JSON into the `beepbox` package's `Song` (`fromJsonObject`, then `toBase64String`), the same parser beepbox.co uses, so what the link plays is what BeepBox will export. `music/run-loop/generate.ts` is the worked example; the parser is `Song.fromJsonObject` in `node_modules/beepbox/synth/synth.ts`.

## Song shape

Top-level fields the generators set:

| Field                                      | Value                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `format`, `version`                        | `"BeepBox"`, `9`.                                                                            |
| `name`                                     | `"Full Steam Astray - <track>"`.                                                             |
| `scale`                                    | `"normal :)"` (no scale lock).                                                               |
| `key`                                      | Note name, e.g. `"F"`. Transposes every pitch channel, so write the tune in C.               |
| `beatsPerBar`                              | `4`.                                                                                         |
| `ticksPerBeat`                             | `4`: 16 ticks per bar, the ÷4 rhythm. Every note tick is in these units.                     |
| `beatsPerMinute`                           | The track's one fixed tempo.                                                                 |
| `introBars`, `loopBars`                    | Bars before the loop, and bars in it. `loopPoints` turns these into seconds for the encoder. |
| `layeredInstruments`, `patternInstruments` | `false`: one instrument per channel.                                                         |
| `channels`                                 | The four voices, below.                                                                      |

Each channel has `type` (`"pitch"` or `"drum"`), `instruments` (one), `patterns` and `sequence`. Pitch channels also set `octaveScrollBar` (the editor's view only).

- **`sequence`** has one entry per bar: a 1-based index into `patterns`, or `0` for a silent bar. Bar count is the longest sequence.
- **A pattern** is `{ notes: [...] }`, one bar long.
- **A note** is `{ pitches, points }`. `pitches` is one or more pitch numbers; several pitches in one note make a chord. `points` is at least two `{ tick, pitchBend, volume }`: the first is the note's start, the last its end, ticks counted from the start of the bar. `pitchBend` is in semitones from the start pitch.

## Pitch numbers

Semitones, with C4 = 36 (C3 = 24, C5 = 48), in the key of C before `key` transposes them. Drum channels instead take pitches 0–11, low to high: in `run-loop`, 2 is the thump, 9 the chuff, 11 a soft tick.

## Voices

The NES-like rule, as instruments:

| Channel  | Instrument                                                          |
| -------- | ------------------------------------------------------------------- |
| Pulse 1  | `type: "chip"`, `wave`: `"square"`, `"1/4 pulse"` or `"1/8 pulse"`. |
| Pulse 2  | Same as pulse 1.                                                    |
| Triangle | `type: "chip"`, `wave: "triangle"`. Usually the bass.               |
| Noise    | `type: "noise"` on the drum channel, `wave: "retro"`.               |

Chords on one voice play as an arpeggio, the way the NES fakes harmony: `effects: ["chord type"]` with `chord: "arpeggio"`. Leave `envelopes`, `eqFilter` and `unison` empty or `"none"`; the chip sound comes from the bare waves.

## Gotchas

- **Notes must be in tick order and must not overlap** within a pattern. BeepBox silently drops any note that starts before the previous one ends. Sort before emitting; play simultaneous pitches as one note with several `pitches`.
- **Volume has four steps.** A point's `volume` (0–100) rounds to 0, 33, 67 or 100.
- **Ticks past the bar's end are dropped.** A point beyond tick 16 never plays; tie across bars with a new note in the next bar.
- **The loop must fit the song.** `introBars + loopBars` greater than the bar count makes `loopPoints` throw, so `pnpm audio:encode` fails.

## Length and tempo

One bar lasts `240 / beatsPerMinute` seconds at 4/4. At the run loop's 132 bpm that is about 1.82 s, so the 60–90 s run loop is 33–50 bars.

## Turning feedback into changes

The human's words are about feel; the generator speaks notes. Common translations:

| Feedback              | Generator change                                                                     |
| --------------------- | ------------------------------------------------------------------------------------ |
| "Bouncier"            | Shorter, detached notes (shorten each note's end tick); more off-beat accents.       |
| "Too busy" (bar _n_)  | Fewer melody notes in that bar; longer values; thin the arpeggio.                    |
| "Too thin" / "bigger" | Double the melody an octave on the second pulse; fuller chords; fanfare rhythm.      |
| "More pompous"        | Dotted rhythms, rising fourths and fifths, a held top note, a march bass.            |
| "Gets repetitive"     | Vary the melody's second half, add a B section, change the bass walk at phrase ends. |

Change only what the feedback names, so the human can hear the difference between two links.
