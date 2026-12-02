// The placement planner: lays out the river ahead one stretch at a time
// (GLOSSARY.md). Seeded, so the same seed lays out the same river. The run asks
// for the next stretch whenever the river ahead needs one and places what it
// returns; the planner only decides what goes where. Not yet in the glossary:
// "placement planner" is the spec's name (CONTEXT.md, #26).

import { difficultyAt } from './difficulty';
import {
  BANK_WIDTH,
  LAUNCH_WIDTH,
  OBSTACLE_TYPES,
  PX_PER_METRE,
  ROCK_SIZE,
  SPAWN_MARGIN,
  type Tuning,
} from './run';
import { MAX_VIEW_HEIGHT, VIEW_WIDTH } from './view';

/** What can be placed on the river. */
export type ObstacleType = 'rock' | 'log';

/** One obstacle the planner put in a stretch. */
export interface Placement {
  /** Which obstacle goes here. */
  readonly type: ObstacleType;
  /** Centre, in native px from the view's left edge. */
  readonly x: number;
  /** Centre, in native px up from the stretch's bottom edge. */
  readonly y: number;
  /** A drifting obstacle's sideways slide, in px/s rightward; none for a static one. */
  readonly slide?: number;
}

/**
 * What a stretch is for: the obstacle-free breather, filler obstacles from the
 * mix around a way through, or a lone moving hazard with the stretch to itself.
 */
export type StretchKind = 'breather' | 'filler' | 'loneMovingHazard';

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
 * every obstacle clear of one way through chosen per stretch. A row that
 * draws a drifting type ends its filler there, and that obstacle comes next
 * as a lone moving hazard. The same stretches for the same seed and distances.
 */
export const createPlanner = (seed: number): Planner => {
  const random = mulberry32(seed);
  const between = (min: number, max: number) => min + random() * Math.max(0, max - min);
  let opened = false;
  /** The drifting type a filler row drew, due next as a lone moving hazard. */
  let lone: ObstacleType | undefined;

  /**
   * A lone moving hazard: `type` alone at the stretch's top, with clear water
   * below it for all it drifts down the river while in view, and a slide that
   * keeps it on the water that long. Both take the tallest view, and the
   * curve's speed at the distance scrolled when the stretch's bottom edge
   * reaches that view's spawn line: the log spawns later, at that speed or faster.
   * shortcut: ignores the warm-up's slower scroll, safe while the opener's breather outlasts it.
   */
  const loneStretch = (type: ObstacleType, tuning: Tuning, distance: number): Stretch => {
    const { size, drift } = OBSTACLE_TYPES[type];
    const speed = drift ? Math.max(0, tuning[drift.speed]) : 0;
    const slideMax = drift ? Math.max(0, tuning[drift.slide]) : 0;
    // From the spawn line until fully below the view, in seconds.
    const spawnLine = MAX_VIEW_HEIGHT + SPAWN_MARGIN;
    const pathLength = spawnLine + size / 2;
    const scrolled = Math.max(0, distance - spawnLine / PX_PER_METRE);
    const inView =
      speed > 0 ? pathLength / (difficultyAt(scrolled, tuning).scrollSpeed + speed) : 0;
    const clearWater = speed * inView;
    const slide = between(-slideMax, slideMax);
    const sideways = slide * inView;
    const x = between(
      BANK_WIDTH + size / 2 + Math.max(0, -sideways),
      VIEW_WIDTH - BANK_WIDTH - size / 2 - Math.max(0, sideways),
    );
    return {
      kind: 'loneMovingHazard',
      length: clearWater + size,
      placements: [{ type, x, y: clearWater + size / 2, slide }],
    };
  };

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
    // shortcut: rows take the rock's size and inset, as the rock is the only static type; use each type's own when the snag lands.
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
      if (type && OBSTACLE_TYPES[type].drift) {
        lone = type;
        break;
      }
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
      if (!opened) {
        opened = true;
        return {
          kind: 'breather',
          length: Math.max(0, tuning.breatherLength) * PX_PER_METRE,
          placements: [],
        };
      }
      if (!lone) {
        const stretch = filler(tuning, distance);
        // A filler whose first row drew a drifting type is no stretch at all: the lone one comes straight away.
        if (!lone || stretch.length > 0) return stretch;
      }
      const type = lone;
      lone = undefined;
      return loneStretch(type, tuning, distance);
    },
  };
};
