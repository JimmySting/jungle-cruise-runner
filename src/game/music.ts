/** Loop start and end in seconds, as `pnpm audio:encode` writes them. Mirrors `LoopPoints` in `scripts/audio.ts`. */
export interface LoopPoints {
  start: number;
  end: number;
}

/** One encoded track: its hashed file URLs (Opus/WebM first, MP3 fallback) and loop. */
export interface MusicTrack {
  urls: string[];
  loop: LoopPoints;
}

// Globbing the encoded files is what makes `vite build` emit them hashed.
const files = import.meta.glob<string>('../assets/audio/*.{webm,mp3}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const loops = import.meta.glob<LoopPoints>('../assets/audio/*.loop.json', {
  eager: true,
  import: 'default',
});

const trackName = (path: string) => path.slice(path.lastIndexOf('/') + 1).split('.')[0]!;
const urlFor = (track: string, extension: string) => files[`../assets/audio/${track}.${extension}`];

/** Every track `pnpm audio:encode` has written, keyed by track name. */
export const MUSIC: Record<string, MusicTrack> = Object.fromEntries(
  Object.entries(loops).map(([path, loop]) => {
    const track = trackName(path);
    const urls = [urlFor(track, 'webm'), urlFor(track, 'mp3')].filter((url) => url !== undefined);
    return [track, { urls, loop }];
  }),
);
