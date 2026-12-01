// The game's own small Web Audio engine (ADR 0004). Graph:
//
//   music source → its own fade gain ─→ music gain ─┐
//   SFX source → ZzFX volume gain ────→ SFX gain ───┴→ master gain → destination
//
// The music and SFX gains are for the Music and SFX toggles, the master for
// Mute. Nothing needed to survive depends on audio: every failure here is
// a warning, and the game plays on silent.

// Must come first: builds the one context before ZzFX's import asks for one.
import { context, restoreAudioContext } from './audio-context';
import { ZZFX } from './vendor/zzfx.js';
import { MUSIC } from './music';
import { SFX, type SfxName } from './sfx';

restoreAudioContext();
// Already ours (see `audio-context.ts`); said again so it never silently isn't.
ZZFX.audioContext = context;

const master = context.createGain();
master.connect(context.destination);
const musicBus = context.createGain();
musicBus.connect(master);
const sfxBus = context.createGain();
sfxBus.connect(master);

/** Gestures that may unlock audio. Several, since browsers count different ones. */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
/** Time constant of the music fade's smoothing between frames, in seconds. */
const FADE_SMOOTHING = 0.02;

/**
 * Whether the context has ever run, after a gesture or because the browser let
 * it start, so showing the page may resume it again.
 */
let unlocked = false;
context.addEventListener('statechange', () => (unlocked ||= context.state === 'running'));

/** Resumes the context, unless the page is hidden, where it stays suspended. */
const resume = () => {
  if (document.hidden || context.state === 'running') return;
  context.resume().catch((error: unknown) => console.warn('Audio did not resume', error));
};

/** A track decoded once, by name. */
const buffers = new Map<string, Promise<AudioBuffer | undefined>>();

/** Decodes `track` from the first of its files this browser can decode (Opus, then MP3). */
const decode = (track: string): Promise<AudioBuffer | undefined> => {
  let buffer = buffers.get(track);
  if (!buffer) {
    buffer = (async () => {
      for (const url of MUSIC[track]?.urls ?? []) {
        try {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`${response.status} ${url}`);
          return await context.decodeAudioData(await response.arrayBuffer());
        } catch (error) {
          console.warn(`Could not decode ${url}`, error);
        }
      }
      console.warn(`No playable file for track ${track}`);
      return undefined;
    })();
    buffers.set(track, buffer);
  }
  return buffer;
};

/** The track playing (or waiting on its decode), with the gain that fades it. */
interface Playing {
  fade: GainNode;
  source?: AudioBufferSourceNode;
  stopped: boolean;
}
let playing: Playing | undefined;

/**
 * Starts the run's audio: the unlock on the first gesture, suspending while
 * the page is hidden, and decoding the run loop ahead of the run. Call once.
 */
export const startAudio = (): void => {
  for (const type of GESTURES) window.addEventListener(type, resume, { capture: true });
  // Blur doesn't suspend: a desktop focus loss holds the run while music plays on.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      context.suspend().catch((error: unknown) => console.warn('Audio did not suspend', error));
    } else if (unlocked) resume();
  });
  for (const track of Object.keys(MUSIC)) void decode(track);
};

/**
 * Plays `track` from the top, looping from its loop start to its loop end with
 * no seam, in place of any track playing. Before the first gesture it waits,
 * silent, and starts from the top then.
 */
export const playMusic = (track: string): void => {
  stopMusic();
  const fade = context.createGain();
  fade.connect(musicBus);
  const entry: Playing = { fade, stopped: false };
  playing = entry;
  void decode(track).then((buffer) => {
    const loop = MUSIC[track]?.loop;
    if (!buffer || !loop || entry.stopped) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loop.start;
    source.loopEnd = loop.end;
    source.connect(fade);
    source.start();
    entry.source = source;
  });
};

/** Sets the playing track's volume, 0 to 1, smoothed between calls; for a fade driven frame by frame. */
export const fadeMusic = (volume: number): void => {
  playing?.fade.gain.setTargetAtTime(volume, context.currentTime, FADE_SMOOTHING);
};

/** Stops the playing track, if any. */
export const stopMusic = (): void => {
  if (!playing) return;
  playing.stopped = true;
  playing.source?.stop();
  playing.fade.disconnect();
  playing = undefined;
};

/**
 * Plays the named SFX into the SFX gain, built fresh so its randomness varies
 * each time. Skipped while the context isn't running (before the first
 * gesture, or hidden), so sounds never pile up to play all at once on resume.
 */
export const playSfx = (name: SfxName): void => {
  if (context.state !== 'running') return;
  const samples = ZZFX.buildSamples(...SFX[name]);
  const buffer = context.createBuffer(1, samples.length, ZZFX.sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = context.createBufferSource();
  source.buffer = buffer;
  // ZzFX's own master volume, so a sound is as loud here as in the designer.
  const volume = context.createGain();
  volume.gain.value = ZZFX.volume;
  source.connect(volume).connect(sfxBus);
  source.onended = () => volume.disconnect();
  source.start();
};

/** What the player has the sound set to: the Music and SFX toggles, and mute. */
export interface Mix {
  readonly music: boolean;
  readonly sfx: boolean;
  readonly muted: boolean;
}

/** The mix last applied, so a call that changes nothing schedules nothing. */
let applied: Mix | undefined;

/** Follows the player's mix: the toggles set the music and SFX gains, mute the master. Cheap to call every frame. */
export const setMix = (mix: Mix): void => {
  if (
    applied &&
    applied.music === mix.music &&
    applied.sfx === mix.sfx &&
    applied.muted === mix.muted
  )
    return;
  applied = { music: mix.music, sfx: mix.sfx, muted: mix.muted };
  const at = context.currentTime;
  for (const [gain, on] of [
    [musicBus.gain, mix.music],
    [sfxBus.gain, mix.sfx],
    [master.gain, !mix.muted],
  ] as const) {
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(on ? 1 : 0, at);
  }
};
