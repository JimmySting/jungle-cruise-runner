// Stub placement planners for the core's tests: fixed rivers, so a test sees
// exactly the rocks it set up and no random ones. Never imported by the game.

import type { Planner } from './planner';
import { ROCK_SIZE } from './run';

/** Endless empty water: a run nothing can hit. */
export const NO_ROCKS: Planner = {
  next: () => ({ kind: 'breather', length: Infinity, placements: [] }),
};

/**
 * One rock at `x` per stretch, sitting on the stretch's bottom edge, with
 * `gap` px of clear water above it: the first rock reaches the spawn line on
 * the first step.
 */
export const rowsAt = (x: number, gap: number): Planner => ({
  next: () => ({
    kind: 'filler',
    length: ROCK_SIZE + gap,
    placements: [{ type: 'rock', x, y: ROCK_SIZE / 2 }],
  }),
});
