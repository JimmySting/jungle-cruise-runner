// The placement planner: lays out the river ahead one stretch at a time
// (GLOSSARY.md). Seeded, so the same seed lays out the same river. The run asks
// for the next stretch whenever the river ahead needs one and places what it
// returns; the planner only decides what goes where. Not yet in the glossary:
// "placement planner" is the spec's name (CONTEXT.md, #26).

import { BANK_WIDTH, LAUNCH_WIDTH, PX_PER_METRE, ROCK_SIZE, type Tuning } from './run';
import { VIEW_WIDTH } from './view';

/** What can be placed on the river. Only the rock exists yet. */
export type ObstacleType = 'rock';

/** One obstacle the planner put in a stretch. */
export interface Placement {
  /** Which obstacle goes here. */
  readonly type: ObstacleType;
  /** Centre, in native px from the view's left edge. */
  readonly x: number;
  /** Centre, in native px up from the stretch's bottom edge. */
  readonly y: number;
}

/** What a stretch is for: the obstacle-free breather, or filler rocks around a way through. */
export type StretchKind = 'breather' | 'filler';

/** A length of river laid out as one unit; everything in it sits wholly inside it. */
export interface Stretch {
  /** Which kind of stretch this is. */
  readonly kind: StretchKind;
  /** Native px of river, from its bottom edge up. */
  readonly length: number;
  /** Lowest first. */
  readonly placements: readonly Placement[];
}

/** Lays out the river one stretch at a time; the run asks for the next one each time the river ahead needs it. */
export interface Planner {
  /** The stretch after the last one, laid out with the current `tuning`. */
  next(tuning: Tuning): Stretch;
}

/** A fresh random seed, for a run that wasn't given one. */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** Mulberry32: a small, fast 32-bit PRNG giving floats in [0, 1). */
const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

/**
 * A planner that opens with the opener's breather, then lays filler forever:
 * one rock per row, the rows the tuned gap apart, every rock clear of one way
 * through chosen per stretch. The same stretches for the same seed.
 */
export const createPlanner = (seed: number): Planner => {
  const random = mulberry32(seed);
  const between = (min: number, max: number) => min + random() * Math.max(0, max - min);
  let opened = false;

  const filler = (tuning: Tuning): Stretch => {
    const { rockHitboxInset, rockGapMin, rockGapMax, wayThroughMargin, fillerLength } = tuning;
    const wayThrough = LAUNCH_WIDTH + Math.max(0, wayThroughMargin);
    const wayLeft = between(BANK_WIDTH, VIEW_WIDTH - BANK_WIDTH - wayThrough);
    // Keeps the hitbox, not the whole sprite, on the water, and the whole sprite out of the way through.
    const halfHitbox = ROCK_SIZE / 2 - rockHitboxInset;
    const minX = BANK_WIDTH + halfHitbox;
    const maxX = VIEW_WIDTH - BANK_WIDTH - halfHitbox;
    const leftRoom = Math.max(0, wayLeft - ROCK_SIZE / 2 - minX);
    const rightStart = wayLeft + wayThrough + ROCK_SIZE / 2;
    const rightRoom = Math.max(0, maxX - rightStart);
    const placements: Placement[] = [];
    let length = 0;
    do {
      // Always x then gap, so a row costs the same two draws whatever the limits.
      const across = random() * (leftRoom + rightRoom);
      const gap = between(Math.max(0, rockGapMin), Math.max(0, rockGapMin, rockGapMax));
      // No room either side of the way through: the row stays empty water.
      if (leftRoom + rightRoom > 0) {
        const x = across < leftRoom ? minX + across : rightStart + (across - leftRoom);
        placements.push({ type: 'rock', x, y: length + ROCK_SIZE / 2 });
      }
      length += ROCK_SIZE + gap;
    } while (length + ROCK_SIZE + Math.max(0, rockGapMin) <= fillerLength * PX_PER_METRE);
    return { kind: 'filler', length, placements };
  };

  return {
    next: (tuning) => {
      if (opened) return filler(tuning);
      opened = true;
      return {
        kind: 'breather',
        length: Math.max(0, tuning.breatherLength) * PX_PER_METRE,
        placements: [],
      };
    },
  };
};
