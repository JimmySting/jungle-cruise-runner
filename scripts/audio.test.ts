import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { loopPoints, sfxLink } from './audio.ts';

/** Smallest BeepBox JSON `loopPoints` reads: one channel whose sequence sets the bar count. */
const song = (settings: {
  beatsPerMinute: number;
  beatsPerBar: number;
  ticksPerBeat: number;
  introBars: number;
  loopBars: number;
  bars: number;
}) => ({
  format: 'BeepBox',
  version: 9,
  beatsPerMinute: settings.beatsPerMinute,
  beatsPerBar: settings.beatsPerBar,
  ticksPerBeat: settings.ticksPerBeat,
  introBars: settings.introBars,
  loopBars: settings.loopBars,
  channels: [
    { type: 'pitch', instruments: [], patterns: [], sequence: Array(settings.bars).fill(0) },
  ],
});

describe('loopPoints', () => {
  test('a song with no intro loops from the start to the end of its loop bars', () => {
    // 120 bpm, 4 beats a bar: 2 s per bar, so 8 loop bars end at 16 s.
    const json = song({
      beatsPerMinute: 120,
      beatsPerBar: 4,
      ticksPerBeat: 4,
      introBars: 0,
      loopBars: 8,
      bars: 8,
    });

    expect(loopPoints(json)).toEqual({ start: 0, end: 16 });
  });

  test('a song with an intro loops from the end of the intro', () => {
    // 90 bpm, 3 beats a bar: 2 s per bar. 2 intro bars, then 4 loop bars.
    const json = song({
      beatsPerMinute: 90,
      beatsPerBar: 3,
      ticksPerBeat: 2,
      introBars: 2,
      loopBars: 4,
      bars: 7,
    });

    expect(loopPoints(json)).toEqual({ start: 4, end: 12 });
  });

  test('rejects a loop that runs past the last bar', () => {
    const json = song({
      beatsPerMinute: 120,
      beatsPerBar: 4,
      ticksPerBeat: 4,
      introBars: 2,
      loopBars: 8,
      bars: 8,
    });

    expect(() => loopPoints(json)).toThrow(/past the last bar/);
  });
});

describe('sfxLink', () => {
  test('opens the sound in the ZzFX designer, leaving default params blank', () => {
    const hit = [
      1.3, 0.1, 80, 0, 0.05, 0.4, 4, 1.5, -3, 0, 0, 0, 0, 0.8, 0, 0.25, 0, 0.6, 0.06, 0, -2500,
    ];

    expect(sfxLink('Hit crunch', hit)).toBe(
      'https://killedbyapixel.github.io/ZzFX/#sound=1.3,0.1,80,,0.05,0.4,4,1.5,-3,,,,,0.8,,0.25,,0.6,0.06,,-2500&name=Hit%20crunch',
    );
  });

  test('drops trailing defaults and treats unset params as defaults', () => {
    expect(sfxLink('beep', [undefined, undefined, 440, 0, 0.1, 0.1, 0, 1])).toBe(
      'https://killedbyapixel.github.io/ZzFX/#sound=,,440,,0.1&name=beep',
    );
  });
});

describe('pnpm audio:encode', () => {
  test('without ffmpeg on the PATH, exits non-zero and says how to install it', () => {
    const script = join(import.meta.dirname, 'encode-audio.ts');
    const result = spawnSync(process.execPath, [script, 'run-loop'], {
      env: { PATH: '' },
      encoding: 'utf8',
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('brew install ffmpeg');
  });
});
