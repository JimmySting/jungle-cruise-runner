// The placement planner: lays out the river ahead one stretch at a time
// (GLOSSARY.md). Seeded, so the same seed lays out the same river. The run asks
// for the next stretch whenever the river ahead needs one and places what it
// returns; the planner only decides what goes where. Not yet in the glossary:
// "placement planner" is the spec's name (CONTEXT.md, #26).

import { difficultyAt } from './difficulty';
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

/** What a stretch is for: the obstacle-free breather, or filler obstacles from the mix around a way through. */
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
  /** The stretch after the last one, starting `distance` m down the river, laid out with the current `tuning` and the difficulty curve there. */
  next(tuning: Tuning, distance: number): Stretch;
}

/** Most a filler row's pitch (one obstacle to the next, centre to centre, in px) strays either side of the density's average, as a share of it. */
const PITCH_SPREAD = 0.5;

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
 * one obstacle per row, drawn from the curve's mix, the rows spaced for the
 * curve's density on average but never closer than the tuned minimum gap,
 * every obstacle clear of one way through chosen per stretch. The same
 * stretches for the same seed and distances.
 */
export const createPlanner = (seed: number): Planner => {
  const random = mulberry32(seed);
  const between = (min: number, max: number) => min + random() * Math.max(0, max - min);
  let opened = false;

  const filler = (tuning: Tuning, distance: number): Stretch => {
    const { rockHitboxInset, rockGapMin, wayThroughMargin, fillerLength } = tuning;
    const { density, mix } = difficultyAt(distance, tuning);
    const types = Object.entries(mix) as [ObstacleType, number][];
    const totalWeight = types.reduce((sum, [, weight]) => sum + weight, 0);
    // No density: the stretch stays empty water.
    if (density <= 0) {
      return { kind: 'filler', length: Math.max(0, fillerLength) * PX_PER_METRE, placements: [] };
    }
    // Pitches spread evenly around the density's average, never below the minimum gap; the spread narrows rather than skews, so the average holds while the minimum allows it.
    const minPitch = ROCK_SIZE + Math.max(0, rockGapMin);
    const meanPitch = Math.max(minPitch, (100 * PX_PER_METRE) / density);
    const lowPitch = Math.max(minPitch, meanPitch * (1 - PITCH_SPREAD));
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
      // Always x, then pitch, then type, so a row costs the same three draws whatever the limits.
      const across = random() * (leftRoom + rightRoom);
      const pitch = between(lowPitch, 2 * meanPitch - lowPitch);
      let pick = random() * totalWeight;
      const type = types.find(([, weight]) => (pick -= weight) < 0)?.[0];
      // No room either side of the way through, or nothing in the mix: the row stays empty water.
      if (leftRoom + rightRoom > 0 && type) {
        const x = across < leftRoom ? minX + across : rightStart + (across - leftRoom);
        placements.push({ type, x, y: length + ROCK_SIZE / 2 });
      }
      length += pitch;
    } while (length + minPitch <= fillerLength * PX_PER_METRE);
    return { kind: 'filler', length, placements };
  };

  return {
    next: (tuning, distance) => {
      if (opened) return filler(tuning, distance);
      opened = true;
      return {
        kind: 'breather',
        length: Math.max(0, tuning.breatherLength) * PX_PER_METRE,
        placements: [],
      };
    },
  };
};
