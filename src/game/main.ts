import { AUTO, Game, Scale, type Types } from 'phaser';
import { MIN_VIEW_HEIGHT, VIEW_WIDTH } from '../core/view';
import { cssColour, PALETTE } from './palette';
import { Hold } from './scenes/Hold';
import { Report } from './scenes/Report';
import { Run } from './scenes/Run';
import { startAudio } from './audio';
import { Title } from './scenes/Title';

// Scale.NONE: the Run scene sizes the canvas itself, in whole device pixels
// per native pixel (src/core/view.ts), on load and on every resize.
const config: Types.Core.GameConfig = {
  type: AUTO,
  // Replaced on the first fit; small so it never overflows the page before then.
  width: VIEW_WIDTH,
  height: MIN_VIEW_HEIGHT,
  backgroundColor: cssColour(PALETTE.darkest),
  pixelArt: true,
  // All audio goes through our own engine, `audio.ts` (ADR 0004).
  audio: { noAudio: true },
  scale: {
    mode: Scale.NONE,
  },
  // Run starts at load and launches Title over itself; Report is launched over it when a run ends.
  // Hold, launched by Run for the whole game, is last so its overlays draw over every other scene.
  scene: [Run, Title, Report, Hold],
};

export const startGame = (parent: string): Game => {
  startAudio();
  return new Game({ ...config, parent });
};
