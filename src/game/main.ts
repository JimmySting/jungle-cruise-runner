import { AUTO, Game, Scale, type Types } from 'phaser';
import { Placeholder } from './scenes/Placeholder';
// Nothing plays audio until M2; importing the music globs is what makes the
// build emit the encoded tracks hashed.
import './music';

// Provisional: FIT keeps the whole canvas on screen at any viewport size.
// Pixel-art scaling, portrait mode and world size are decided in M1.
const config: Types.Core.GameConfig = {
  type: AUTO,
  backgroundColor: '#1f4d3a',
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [Placeholder],
};

export const startGame = (parent: string): Game => new Game({ ...config, parent });
