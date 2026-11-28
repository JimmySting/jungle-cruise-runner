import { describe, expect, it } from 'vitest';
import { GAME_TITLE } from './index';

describe('core smoke test', () => {
  it('exports the game title', () => {
    expect(GAME_TITLE).toBe('Full Steam Astray');
  });
});
