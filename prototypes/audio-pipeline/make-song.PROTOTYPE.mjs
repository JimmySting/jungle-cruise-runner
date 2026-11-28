// PROTOTYPE — throwaway. Emits a BeepBox JSON run-loop sketch.
// Run: node prototypes/audio-pipeline/make-song.PROTOTYPE.mjs > prototypes/audio-pipeline/run-loop-sketch.PROTOTYPE.json
// Written in C, transposed to F by the song key. 16 ticks per bar (4 beats x 4).

const N = { G3: 31, A3: 33, B3: 35, C4: 36, D4: 38, E4: 40, F4: 41, G4: 43, A4: 45, B4: 47, C5: 48, D5: 50, E5: 52, F5: 53, G5: 55, A5: 57 };

const note = (pitches, start, len, volume = 100) => ({
  pitches: [].concat(pitches),
  points: [
    { tick: start, pitchBend: 0, volume },
    { tick: start + len, pitchBend: 0, volume: Math.round(volume * 0.6) },
  ],
});

// melody: [name, eighths]; "r" = rest
const melodyBars = [
  [["G4", 1], ["C5", 1], ["E5", 1], ["G5", 2], ["E5", 1], ["C5", 2]],
  [["D5", 1], ["E5", 1], ["F5", 1], ["E5", 1], ["D5", 2], ["C5", 2]],
  [["B4", 1], ["D5", 1], ["G5", 1], ["F5", 1], ["E5", 1], ["D5", 1], ["B4", 2]],
  [["C5", 2], ["G4", 1], ["C5", 1], ["E5", 4]],
  [["A5", 2], ["G5", 1], ["F5", 1], ["C5", 2], ["F5", 2]],
  [["E5", 1], ["F5", 1], ["G5", 1], ["E5", 1], ["C5", 2], ["G4", 2]],
  [["F5", 1], ["E5", 1], ["D5", 1], ["B4", 1], ["G4", 1], ["A4", 1], ["B4", 2]],
  [["C5", 3], ["G4", 1], ["C5", 2], ["r", 2]],
];
const chords = { C: [N.C4, N.E4, N.G4], G7: [N.B3, N.D4, N.F4], F: [N.A3, N.C4, N.F4] };
const prog = ["C", "C", "G7", "C", "F", "C", "G7", "C"];
const bassRoot = { C: [24, 31], G7: [19, 26], F: [17, 24] }; // root, fifth (oom ... oom)

const melodyPatterns = melodyBars.map((bar) => {
  let t = 0;
  const notes = [];
  for (const [n, e] of bar) {
    if (n !== "r") notes.push(note(N[n], t, e * 2 - (e > 1 ? 1 : 0), 100));
    t += e * 2;
  }
  return { notes };
});
// oom-pah: arpeggiated triad on beats 2 and 4
const chordPatterns = prog.map((c) => ({ notes: [note(chords[c], 4, 3, 70), note(chords[c], 12, 3, 70)] }));
// marching bass: root beat 1, fifth beat 3, walk-up pickup on bar 8
const bassPatterns = prog.map((c, i) => {
  const [r, f] = bassRoot[c];
  const notes = [note(r, 0, 3), note(f, 8, 3)];
  if (i === 7) notes.push(note(19, 12, 2), note(23, 14, 2));
  return { notes };
});
// noise: thump on 1 and 3, chuff on 2 and 4, soft steam ticks on off-eighths
const drumPattern = {
  notes: [
    note(2, 0, 2, 100), note(9, 4, 2, 80), note(2, 8, 2, 100), note(9, 12, 2, 80),
    ...[2, 6, 10, 14].map((t) => note(11, t, 1, 35)),
  ].sort((a, b) => a.points[0].tick - b.points[0].tick), // BeepBox drops out-of-order notes
};

const chip = (wave, volume, chord = "arpeggio") => ({
  type: "chip", volume, eqFilter: [], effects: ["chord type"], chord,
  fadeInSeconds: 0, fadeOutTicks: -1, wave, unison: "none", envelopes: [],
});

const song = {
  format: "BeepBox", version: 9, name: "Full Steam Astray - run loop sketch",
  scale: "normal :)", key: "F", introBars: 0, loopBars: 8,
  beatsPerBar: 4, ticksPerBeat: 4, beatsPerMinute: 132,
  layeredInstruments: false, patternInstruments: false,
  channels: [
    { type: "pitch", octaveScrollBar: 3, instruments: [chip("square", 80)], patterns: melodyPatterns, sequence: [1, 2, 3, 4, 5, 6, 7, 8] },
    { type: "pitch", octaveScrollBar: 2, instruments: [chip("1/4 pulse", 60)], patterns: chordPatterns, sequence: [1, 2, 3, 4, 5, 6, 7, 8] },
    { type: "pitch", octaveScrollBar: 1, instruments: [chip("triangle", 100)], patterns: bassPatterns, sequence: [1, 2, 3, 4, 5, 6, 7, 8] },
    { type: "drum", instruments: [{ type: "noise", volume: 70, eqFilter: [], effects: [], fadeInSeconds: 0, fadeOutTicks: -1, wave: "retro", envelopes: [] }], patterns: [drumPattern], sequence: [1, 1, 1, 1, 1, 1, 1, 1] },
  ],
};

process.stdout.write(JSON.stringify(song, null, 1));
