// Stub placement planners for the core's tests: fixed rivers, so a test sees
// exactly the obstacles it set up and no random ones. Never imported by the game.

import { type Bank, crocX, type ObstacleType, type Planner, snagX } from './planner';
import { CRATE_SIZE, OBSTACLE_TYPES, ROCK_SIZE } from './run';

/** Endless empty water: a run nothing can hit. */
export const NO_ROCKS: Planner = {
  next: () => ({ kind: 'breather', length: Infinity, placements: [] }),
};

/**
 * One obstacle of `type` at `x` per stretch, sitting on the stretch's bottom
 * edge, with `gap` px of clear water above it, sliding `slide` px/s if it
 * drifts: the first spawns as soon as the river brings its centre to the spawn line.
 */
const rows = (type: ObstacleType, x: number, gap: number, slide = 0): Planner => {
  const { height } = OBSTACLE_TYPES[type];
  return {
    next: () => ({
      kind: 'filler',
      length: height + gap,
      placements: [{ type, x, y: height / 2, slide }],
    }),
  };
};

/** One rock at `x` per stretch, with `gap` px of clear water above it. */
export const rowsAt = (x: number, gap: number): Planner => rows('rock', x, gap);

/** One snag on `bank` per stretch, with `gap` px of clear water above it. */
export const snagRows = (bank: Bank, gap: number): Planner => rows('snag', snagX(bank), gap);

/** One log at `x` per stretch, sliding `slide` px/s, with `gap` px of clear water above it. */
export const logRows = (x: number, gap: number, slide = 0): Planner => rows('log', x, gap, slide);

/** One hippo at `x` per stretch, with `gap` px of clear water above it. */
export const hippoRows = (x: number, gap: number): Planner => rows('hippo', x, gap);

/** One duck at `x` per stretch, sliding `slide` px/s, with `gap` px of clear water above it. */
export const duckRows = (x: number, gap: number, slide = 0): Planner => rows('duck', x, gap, slide);
/** One crocodile waiting on `bank` per stretch, with `gap` px of clear water above it. */
export const crocRows = (bank: Bank, gap: number): Planner => rows('croc', crocX(bank), gap);

/** One whirlpool at `x` per stretch, with `gap` px of clear water above it. */
export const whirlpoolRows = (x: number, gap: number): Planner => rows('whirlpool', x, gap);

/** One patch of reeds at `x` per stretch, with `gap` px of clear water above it. */
export const reedsRows = (x: number, gap: number): Planner => rows('reeds', x, gap);

/** One eddy at `x` per stretch, with `gap` px of clear water above it. */
export const eddyRows = (x: number, gap: number): Planner => rows('eddy', x, gap);

/**
 * One crate slot at `x` per stretch, `gap` px above a rock at `rockX` on the
 * stretch's bottom edge (or above that edge, with no rock), with `gap` px of
 * clear water above the slot.
 */
export const crateRows = (x: number, gap: number, rockX?: number): Planner => {
  const below = rockX === undefined ? 0 : ROCK_SIZE;
  return {
    next: () => ({
      kind: 'filler',
      length: below + gap + CRATE_SIZE + gap,
      placements: rockX === undefined ? [] : [{ type: 'rock', x: rockX, y: ROCK_SIZE / 2 }],
      crate: { x, y: below + gap + CRATE_SIZE / 2 },
    }),
  };
};
