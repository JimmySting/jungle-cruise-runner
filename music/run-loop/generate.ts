// Run-loop sketch: 8 bars at 132 bpm in F major, four NES-style voices.
// Run: node music/run-loop/generate.ts
// Writes song.json next to this file and prints the beepbox.co link.
//
// Written in C, transposed to F by the song key. 16 ticks per bar (4 beats x 4).

import { emitSong } from '../../scripts/audio.ts';

const N = {
  G3: 31,
  A3: 33,
  B3: 35,
  C4: 36,
  D4: 38,
  E4: 40,
  F4: 41,
  G4: 43,
  A4: 45,
  B4: 47,
  C5: 48,
  D5: 50,
  E5: 52,
  F5: 53,
  G5: 55,
  A5: 57,
};
type NoteName = keyof typeof N;

const note = (pitches: number | number[], start: number, length: number, volume = 100) => ({
  pitches: ([] as number[]).concat(pitches),
  points: [
    { tick: start, pitchBend: 0, volume },
    { tick: start + length, pitchBend: 0, volume: Math.round(volume * 0.6) },
  ],
});

// Melody, one entry per bar: [note, eighths]; "r" is a rest.
const melodyBars: [NoteName | 'r', number][][] = [
  [
    ['G4', 1],
    ['C5', 1],
    ['E5', 1],
    ['G5', 2],
    ['E5', 1],
    ['C5', 2],
  ],
  [
    ['D5', 1],
    ['E5', 1],
    ['F5', 1],
    ['E5', 1],
    ['D5', 2],
    ['C5', 2],
  ],
  [
    ['B4', 1],
    ['D5', 1],
    ['G5', 1],
    ['F5', 1],
    ['E5', 1],
    ['D5', 1],
    ['B4', 2],
  ],
  [
    ['C5', 2],
    ['G4', 1],
    ['C5', 1],
    ['E5', 4],
  ],
  [
    ['A5', 2],
    ['G5', 1],
    ['F5', 1],
    ['C5', 2],
    ['F5', 2],
  ],
  [
    ['E5', 1],
    ['F5', 1],
    ['G5', 1],
    ['E5', 1],
    ['C5', 2],
    ['G4', 2],
  ],
  [
    ['F5', 1],
    ['E5', 1],
    ['D5', 1],
    ['B4', 1],
    ['G4', 1],
    ['A4', 1],
    ['B4', 2],
  ],
  [
    ['C5', 3],
    ['G4', 1],
    ['C5', 2],
    ['r', 2],
  ],
];
const chords = { C: [N.C4, N.E4, N.G4], G7: [N.B3, N.D4, N.F4], F: [N.A3, N.C4, N.F4] };
const progression: (keyof typeof chords)[] = ['C', 'C', 'G7', 'C', 'F', 'C', 'G7', 'C'];
// Root and fifth (oom ... oom).
const bassRootAndFifth = { C: [24, 31], G7: [19, 26], F: [17, 24] } as const;

const melodyPatterns = melodyBars.map((bar) => {
  let tick = 0;
  const notes = [];
  for (const [name, eighths] of bar) {
    if (name !== 'r') notes.push(note(N[name], tick, eighths * 2 - (eighths > 1 ? 1 : 0)));
    tick += eighths * 2;
  }
  return { notes };
});
// Oom-pah: arpeggiated triad on beats 2 and 4.
const chordPatterns = progression.map((chord) => ({
  notes: [note(chords[chord], 4, 3, 70), note(chords[chord], 12, 3, 70)],
}));
// Marching bass: root on beat 1, fifth on beat 3, walk-up pickup in bar 8.
const bassPatterns = progression.map((chord, bar) => {
  const [root, fifth] = bassRootAndFifth[chord];
  const notes = [note(root, 0, 3), note(fifth, 8, 3)];
  if (bar === progression.length - 1) notes.push(note(19, 12, 2), note(23, 14, 2));
  return { notes };
});
// Noise: thump on 1 and 3, chuff on 2 and 4, soft steam ticks on the off-eighths.
const drumPattern = {
  notes: [
    note(2, 0, 2, 100),
    note(9, 4, 2, 80),
    note(2, 8, 2, 100),
    note(9, 12, 2, 80),
    ...[2, 6, 10, 14].map((tick) => note(11, tick, 1, 35)),
  ].sort((a, b) => a.points[0]!.tick - b.points[0]!.tick), // BeepBox drops out-of-order notes
};

const chip = (wave: string, volume: number) => ({
  type: 'chip',
  volume,
  eqFilter: [],
  effects: ['chord type'],
  chord: 'arpeggio',
  fadeInSeconds: 0,
  fadeOutTicks: -1,
  wave,
  unison: 'none',
  envelopes: [],
});

const bars = progression.length;
// Pattern n plays in bar n.
const everyBar = progression.map((_, bar) => bar + 1);

await emitSong(import.meta.dirname, {
  format: 'BeepBox',
  version: 9,
  name: 'Full Steam Astray - run loop sketch',
  scale: 'normal :)',
  key: 'F',
  introBars: 0,
  loopBars: bars,
  beatsPerBar: 4,
  ticksPerBeat: 4,
  beatsPerMinute: 132,
  layeredInstruments: false,
  patternInstruments: false,
  channels: [
    {
      type: 'pitch',
      octaveScrollBar: 3,
      instruments: [chip('square', 80)],
      patterns: melodyPatterns,
      sequence: everyBar,
    },
    {
      type: 'pitch',
      octaveScrollBar: 2,
      instruments: [chip('1/4 pulse', 60)],
      patterns: chordPatterns,
      sequence: everyBar,
    },
    {
      type: 'pitch',
      octaveScrollBar: 1,
      instruments: [chip('triangle', 100)],
      patterns: bassPatterns,
      sequence: everyBar,
    },
    {
      type: 'drum',
      instruments: [
        {
          type: 'noise',
          volume: 70,
          eqFilter: [],
          effects: [],
          fadeInSeconds: 0,
          fadeOutTicks: -1,
          wave: 'retro',
          envelopes: [],
        },
      ],
      patterns: [drumPattern],
      sequence: Array<number>(bars).fill(1),
    },
  ],
});
