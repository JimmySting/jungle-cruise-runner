import type { Game } from 'phaser';
import { startGame } from './game/main';

declare global {
  interface Window {
    /** The running game, for the smoke test (e2e/boot.spec.ts) and devtools. */
    game?: Game;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const game = startGame('game-container');
  window.game = game;
  // Dev builds only: the whole branch, panel module included, is dropped from production.
  if (import.meta.env.DEV) {
    void import('./game/dev/tuning-panel').then(({ mountTuningPanel }) => mountTuningPanel(game));
  }
});
