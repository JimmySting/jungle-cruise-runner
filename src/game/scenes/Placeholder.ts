import { Scene } from 'phaser';
import { GAME_TITLE } from '../../core';

export class Placeholder extends Scene {
  constructor() {
    super('Placeholder');
  }

  create(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, GAME_TITLE, {
        fontFamily: 'sans-serif',
        fontSize: '48px',
        color: '#f4e9c8',
      })
      .setOrigin(0.5);
  }
}
