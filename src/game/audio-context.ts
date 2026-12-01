// The game's only AudioContext (ADR 0004), built before ZzFX loads.
//
// Importing `vendor/zzfx.js` runs `new AudioContext` at once, and that file is
// never edited. So `audio.ts` imports this module first: it builds our context,
// then stands in for the `AudioContext` constructor with one that hands ours
// back, so ZzFX's import gets ours too. `audio.ts` imports ZzFX next and calls
// `restoreAudioContext()` straight after. ES modules run in import order, in
// dev and in the bundle alike.

/** `navigator.audioSession`, where it exists (Safari). TypeScript's DOM lib has no type for it. */
interface AudioSession {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}

// Before the first unlock: ambient follows the ringer switch and mixes with the
// player's own audio instead of stopping it.
const { audioSession } = navigator as Navigator & { audioSession?: AudioSession };
if (audioSession) audioSession.type = 'ambient';

const NativeAudioContext = window.AudioContext;

/** The game's only AudioContext. Starts suspended until the first gesture. */
export const context = new NativeAudioContext();

window.AudioContext = function AudioContext() {
  return context;
} as unknown as typeof window.AudioContext;

/** Puts the real `AudioContext` constructor back, once ZzFX has loaded. */
export const restoreAudioContext = (): void => {
  window.AudioContext = NativeAudioContext;
};
