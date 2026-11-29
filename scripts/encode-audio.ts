// pnpm audio:encode <track>
//
// Encodes music/wav/<track>.wav (exported by hand from BeepBox) into Opus in
// WebM plus an MP3 fallback, and writes the loop points from the track's
// BeepBox JSON next to them in src/assets/audio/. The encoded files are
// committed; the WAVs are not, so CI never needs ffmpeg.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  AUDIO_ASSETS_DIR,
  MUSIC_DIR,
  SONG_FILE,
  WAV_DIR,
  loopPoints,
  type BeepBoxTiming,
} from './audio.ts';

const fail = (message: string): never => {
  console.error(`audio:encode: ${message}`);
  process.exit(1);
};

const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
if (probe.error || probe.status !== 0) {
  fail('ffmpeg not found. Install it with: brew install ffmpeg');
}

const track = process.argv[2];
if (!track) fail('usage: pnpm audio:encode <track>');

const songPath = join(MUSIC_DIR, track!, SONG_FILE);
if (!existsSync(songPath)) fail(`no track "${track}": ${relative('.', songPath)} is missing`);
const wavPath = join(WAV_DIR, `${track}.wav`);
if (!existsSync(wavPath)) {
  fail(`${relative('.', wavPath)} is missing. Export it from BeepBox (File > Export Song > .wav)`);
}

const song = JSON.parse(await readFile(songPath, 'utf8')) as BeepBoxTiming;
const loop = loopPoints(song);

await mkdir(AUDIO_ASSETS_DIR, { recursive: true });
const out = (extension: string) => join(AUDIO_ASSETS_DIR, `${track}.${extension}`);

const encode = (codec: string[], target: string) => {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', wavPath, '-map_metadata', '-1'];
  const result = spawnSync('ffmpeg', [...args, ...codec, target], { stdio: 'inherit' });
  if (result.status !== 0) fail(`ffmpeg failed writing ${relative('.', target)}`);
  console.log(`wrote ${relative('.', target)}`);
};

encode(['-c:a', 'libopus', '-b:a', '96k'], out('webm'));
encode(['-c:a', 'libmp3lame', '-b:a', '128k'], out('mp3'));

await writeFile(out('loop.json'), JSON.stringify(loop) + '\n');
console.log(`wrote ${relative('.', out('loop.json'))} (loop ${loop.start}s to ${loop.end}s)`);
