// Types for `zzfx.js`: ZzFX.js v1.4.0 by Frank Force (MIT), copied unmodified
// from https://github.com/KilledByAPixel/ZzFX at commit
// ac5a4727a44e5506a12f7340087e0b889cfd69dc, the code the ZzFX designer runs.
// To update, replace `zzfx.js` with a newer upstream ZzFX.js and recheck these
// types; never edit `zzfx.js` itself.
//
// Importing `zzfx.js` creates ZzFX's AudioContext straight away, and browsers
// start it suspended until a user gesture.

import type { ZzfxParams } from '../sfx.ts';

/** Plays a ZzFX sound from its parameters. */
export function zzfx(...params: ZzfxParams): AudioBufferSourceNode;

/** ZzFX's shared engine. */
export const ZZFX: {
  /** Master volume scale for every sound. */
  volume: number;
  sampleRate: number;
  audioContext: AudioContext;
  /** Builds and plays a sound from its parameters. */
  play(...params: ZzfxParams): AudioBufferSourceNode;
  /** Plays already-built samples, one array per channel. */
  playSamples(
    sampleChannels: Float32Array[],
    volumeScale?: number,
    rate?: number,
    pan?: number,
    loop?: boolean,
  ): AudioBufferSourceNode;
  /** Renders a sound's parameters to samples without playing them. */
  buildSamples(...params: ZzfxParams): Float32Array;
  /** Frequency `semitoneOffset` semitones from `rootNoteFrequency`. */
  getNote(semitoneOffset?: number, rootNoteFrequency?: number): number;
};

/** A sound rendered once up front, then played as often as needed. */
export class ZZFXSound {
  constructor(zzfxSound?: (number | undefined)[]);
  play(
    volume?: number,
    pitch?: number,
    randomnessScale?: number,
    pan?: number,
    loop?: boolean,
  ): AudioBufferSourceNode | undefined;
}
