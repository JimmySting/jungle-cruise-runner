import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Song } from 'beepbox';
import type { ZzfxParams } from '../src/game/sfx.ts';

/** Folder holding one subfolder per track: its generator and the BeepBox JSON it emitted. */
export const MUSIC_DIR = join(import.meta.dirname, '..', 'music');
/** Gitignored folder the human exports each track's WAV into, as `<track>.wav`. */
export const WAV_DIR = join(MUSIC_DIR, 'wav');
/** Where encoded tracks land; Vite hashes them on build (see `src/game/music.ts`). */
export const AUDIO_ASSETS_DIR = join(import.meta.dirname, '..', 'src', 'assets', 'audio');
/** File name of the BeepBox JSON in each track folder. */
export const SONG_FILE = 'song.json';

/** The parts of a BeepBox JSON song that set its timing. */
export interface BeepBoxTiming {
  beatsPerMinute: number;
  beatsPerBar: number;
  ticksPerBeat: number;
  introBars: number;
  loopBars: number;
  channels: { sequence: unknown[] }[];
}

/** Loop start and end, in seconds from the start of the exported WAV. Mirrored in `src/game/music.ts`. */
export interface LoopPoints {
  start: number;
  end: number;
}

/**
 * Where the loop sits in a WAV exported from `song`: it starts after the
 * intro bars and ends after the loop bars. Assumes the WAV starts at bar 1.
 */
export function loopPoints(song: BeepBoxTiming): LoopPoints {
  const { beatsPerMinute, beatsPerBar, ticksPerBeat, introBars, loopBars } = song;
  const bars = Math.max(0, ...song.channels.map((channel) => channel.sequence.length));
  if (introBars + loopBars > bars) {
    throw new Error(
      `loop (bars ${introBars + 1}-${introBars + loopBars}) runs past the last bar (${bars})`,
    );
  }
  const secondsPerTick = 60 / (beatsPerMinute * ticksPerBeat);
  const ticksPerBar = beatsPerBar * ticksPerBeat;
  const barTime = (bar: number) => bar * ticksPerBar * secondsPerTick;
  return { start: barTime(introBars), end: barTime(introBars + loopBars) };
}

/** A `beepbox.co` link that opens `song` (BeepBox JSON) ready to play. */
export function beepboxLink(song: object): string {
  const parsed = new Song();
  parsed.fromJsonObject(song);
  return `https://www.beepbox.co/#${parsed.toBase64String()}`;
}

/**
 * What every track generator ends with: writes `song` as the track's BeepBox
 * JSON into `trackDir` and prints the link to listen to it.
 */
export async function emitSong(trackDir: string, song: object): Promise<void> {
  await mkdir(trackDir, { recursive: true });
  await writeFile(join(trackDir, SONG_FILE), JSON.stringify(song, null, 1) + '\n');
  console.log(beepboxLink(song));
}

/** ZzFX's default value for each parameter, in parameter order (see `src/game/vendor/zzfx.js`). */
const ZZFX_DEFAULTS = [1, 0.05, 220, 0, 0, 0.1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];

/**
 * A ZzFX designer link that opens the sound `params` as a library entry
 * called `name`. Same format as the designer's own Share button: defaults
 * are left blank and trailing defaults dropped.
 */
export function sfxLink(name: string, params: ZzfxParams): string {
  const isDefault = (value: number | undefined, i: number) =>
    value === undefined || value === ZZFX_DEFAULTS[i];
  const fields = params.map((value, i) => (isDefault(value, i) ? '' : String(value)));
  while (fields.length > 0 && fields[fields.length - 1] === '') fields.pop();
  return `https://killedbyapixel.github.io/ZzFX/#sound=${fields.join(',')}&name=${encodeURIComponent(name)}`;
}
