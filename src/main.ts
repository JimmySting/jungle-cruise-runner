import type { Game } from 'phaser';
import { startGame } from './game/main';

declare global {
  interface Window {
    /** The running game, for the smoke test (e2e/boot.spec.ts) and devtools. */
    game?: Game;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.game = startGame('game-container');
});
