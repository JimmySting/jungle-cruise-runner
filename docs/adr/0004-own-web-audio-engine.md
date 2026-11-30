# Our own Web Audio engine, not Phaser's sound manager

The game plays all audio through a small Web Audio module of its own that owns the game's only `AudioContext`. Phaser's sound manager is turned off (`audio: { noAudio: true }`). Music plays from the decoded buffer through an `AudioBufferSourceNode` whose `loopStart` and `loopEnd` come from each track's `loop.json`. This lets a track loop back to a point after its intro with no seam, as the audio spec requires. Phaser 4.2 can't do this: it loops a sound or marker as a whole, by scheduling a second source. ZzFX is pointed at the same context (`ZZFX.audioContext`), and its samples are played into our own graph rather than through `zzfx()`, which connects straight to `destination`. The graph is music gain + SFX gain → master (mute) gain → destination. The Music and SFX toggles set the first two gains, and **Mute** sets the master gain.

A reader will expect `this.sound` in a Phaser game. Don't move audio back to it without solving loop points and ZzFX routing first.

## Considered options

- **Phaser's sound manager for music, ZzFX on its own context**: built-in unlock and blur handling, but no loop points inside a track, and two contexts each needing their own unlock, suspend and mute.
- **Phaser for music, with SFX routed into `game.sound.destination`**: fixes mute, but still leaves no loop points.
- **Encode each loop without an intro so Phaser's whole-sound loop works**: drops intros from every track and changes the BeepBox export and `audio:encode` pipeline.

## Consequences

- We do the unlock ourselves: the first gesture resumes the context, and a toggle tap counts as a gesture.
- Pause follows `visibilitychange` (suspend when hidden, resume when visible), not window blur. A desktop focus loss holds the run while music plays on.
- On iOS the module sets `navigator.audioSession.type = 'ambient'` where it exists, before the first unlock, through a local type declaration, because TypeScript's DOM lib has no type for it.
