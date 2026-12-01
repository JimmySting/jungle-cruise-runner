// Every SFX, as a ZzFX parameter array. Sounds render at runtime from these
// arrays (see `vendor/zzfx.js`), so there are no SFX audio files.
//
// To tweak one: run `pnpm sfx:links`, open its link in the ZzFX designer,
// adjust the sliders, then paste the designer's array back in here.
//
// Kept as plain data so `scripts/sfx-links.ts` can import it under Node.

/**
 * ZzFX parameters, in order: volume, randomness, frequency, attack, sustain,
 * release, shape (0 sin, 1 triangle, 2 saw, 3 tan, 4 noise, 5 square),
 * shapeCurve, slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise,
 * modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
 * (positive high-pass, negative low-pass). `undefined` or a missing
 * trailing param means ZzFX's default.
 */
export type ZzfxParams = readonly (number | undefined)[];

/** Every named SFX. Drafts from the audio-pipeline prototype until a human polishes them. */
export const SFX = {
  /** Hull takes a hazard: crunchy, splintery, a bit comic, not an explosion. */
  hit: [1.3, 0.1, 80, 0, 0.05, 0.4, 4, 1.5, -3, 0, 0, 0, 0, 0.8, 0, 0.25, 0, 0.6, 0.06, 0, -2500],
  /** The _Probably Fine_ toots proudly: breathy, fluttery, slightly off-key. */
  whistle: [
    0.7, 0, 740, 0.06, 0.5, 0.3, 0, 1, 0, 0, 0, 0, 0.05, 0.1, 0, 0, 0.04, 0.9, 0.04, 0.15, 0,
  ],
  /** The launch nudges a bank: soft woody thud, harmless so not alarming. */
  bump: [1, 0.05, 55, 0, 0.04, 0.15, 1, 1, -6, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.7, 0.02, 0, -800],
  /** Gag obstacle, the rubber duck: a two-part squee-squeak. */
  duck: [0.6, 0.05, 850, 0.01, 0.08, 0.06, 2, 1, 30, 0, 0, 0, 0.07, 0, 0, 0, 0, 0.6, 0.02, 0, 2000],
  /** The incident report gets stamped: heavy thunk plus papery slap. */
  stamp: [
    1.2, 0.05, 110, 0, 0.01, 0.12, 4, 2, -4, 0, 0, 0, 0, 3, 0, 0.15, 0.02, 0.5, 0.01, 0, -1800,
  ],
  /** A UI button takes a press: one short, plain square-wave tick. A placeholder until M4b's UI sounds. */
  blip: [0.4, 0, 660, 0, 0.02, 0.04, 5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
} satisfies Record<string, ZzfxParams>;

/** Name of a sound in `SFX`. */
export type SfxName = keyof typeof SFX;
