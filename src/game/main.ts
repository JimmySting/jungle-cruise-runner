import { AUTO, Game, type Types } from 'phaser';
import { Placeholder } from './scenes/Placeholder';

// Scaling, portrait mode and world size are decided in M1; Phaser defaults for now.
const config: Types.Core.GameConfig = {
  type: AUTO,
  backgroundColor: '#1f4d3a',
  scene: [Placeholder],
};

export const startGame = (parent: string): Game => new Game({ ...config, parent });
