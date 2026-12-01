import { AUTO, Game, Scale, type Types } from 'phaser';
import { MIN_VIEW_HEIGHT, VIEW_WIDTH } from '../core/view';
import { cssColour, PALETTE } from './palette';
import { Report } from './scenes/Report';
import { Run } from './scenes/Run';
import { Title } from './scenes/Title';
// Nothing plays audio until M2; importing the music globs is what makes the
// build emit the encoded tracks hashed.
import './music';

// Scale.NONE: the Run scene sizes the canvas itself, in whole device pixels
// per native pixel (src/core/view.ts), on load and on every resize.
const config: Types.Core.GameConfig = {
  type: AUTO,
  // Replaced on the first fit; small so it never overflows the page before then.
  width: VIEW_WIDTH,
  height: MIN_VIEW_HEIGHT,
  backgroundColor: cssColour(PALETTE.darkest),
  pixelArt: true,
  scale: {
    mode: Scale.NONE,
  },
  // Run starts at load and launches Title over itself; Report is launched over it when a run ends.
  scene: [Run, Title, Report],
};

export const startGame = (parent: string): Game => new Game({ ...config, parent });
