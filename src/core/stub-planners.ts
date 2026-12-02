// Stub placement planners for the core's tests: fixed rivers, so a test sees
// exactly the obstacles it set up and no random ones. Never imported by the game.

import type { ObstacleType, Planner } from './planner';
import { OBSTACLE_TYPES } from './run';

/** Endless empty water: a run nothing can hit. */
export const NO_ROCKS: Planner = {
  next: () => ({ kind: 'breather', length: Infinity, placements: [] }),
};

/**
 * One `type` obstacle (a rock unless given) at `x` per stretch, sitting on the
 * stretch's bottom edge, with `gap` px of clear water above it, sliding `slide`
 * px/s if it drifts: the first reaches the spawn line on the first step.
 */
export const rowsAt = (x: number, gap: number, type: ObstacleType = 'rock', slide = 0): Planner => {
  const { size } = OBSTACLE_TYPES[type];
  return {
    next: () => ({
      kind: 'filler',
      length: size + gap,
      placements: [{ type, x, y: size / 2, slide }],
    }),
  };
};
