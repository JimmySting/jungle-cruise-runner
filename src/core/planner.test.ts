import { describe, expect, it } from 'vitest';
import { createPlanner, type Stretch } from './planner';
import {
  BANK_WIDTH,
  DEFAULT_TUNING,
  LAUNCH_WIDTH,
  PX_PER_METRE,
  ROCK_SIZE,
  type Tuning,
} from './run';
import { VIEW_WIDTH } from './view';

/** Seeds every many-seed test runs over. */
const SEEDS = Array.from({ length: 200 }, (_, i) => i);

/** The first `count` stretches a planner seeded with `seed` lays out. */
const river = (seed: number, count = 30, tuning: Tuning = DEFAULT_TUNING): Stretch[] => {
  const planner = createPlanner(seed);
  return Array.from({ length: count }, () => planner.next(tuning));
};

/** The widest way through `stretch`, in px: water no obstacle sprite in it reaches, along its whole length. */
const widestWayThrough = ({ placements }: Stretch): number => {
  const sprites = placements
    .map(({ x }) => [x - ROCK_SIZE / 2, x + ROCK_SIZE / 2] as const)
    .sort(([a], [b]) => a - b);
  let widest = 0;
  let open = BANK_WIDTH;
  for (const [left, right] of sprites) {
    widest = Math.max(widest, left - open);
    open = Math.max(open, right);
  }
  return Math.max(widest, VIEW_WIDTH - BANK_WIDTH - open);
};

describe('planner', () => {
  it.each(SEEDS.slice(0, 20))('opens with the breather, seed %i', (seed) => {
    const [first] = river(seed, 1);
    expect(first).toEqual({
      kind: 'breather',
      length: DEFAULT_TUNING.breatherLength * PX_PER_METRE,
      placements: [],
    });
  });

  it('keeps every placement inside its own stretch, so stretches never overlap', () => {
    for (const seed of SEEDS) {
      for (const { length, placements } of river(seed)) {
        expect(length).toBeGreaterThan(0);
        // The whole rock sprite inside the stretch.
        for (const { y } of placements) {
          expect(y - ROCK_SIZE / 2).toBeGreaterThanOrEqual(0);
          expect(y + ROCK_SIZE / 2).toBeLessThanOrEqual(length);
        }
      }
    }
  });

  it('follows the breather with filler, each leaving a way through wider than the launch', () => {
    const wayThrough = LAUNCH_WIDTH + DEFAULT_TUNING.wayThroughMargin;
    for (const seed of SEEDS) {
      const [, ...rest] = river(seed);
      for (const stretch of rest) {
        expect(stretch.kind).toBe('filler');
        expect(stretch.placements.length).toBeGreaterThan(0);
        expect(widestWayThrough(stretch)).toBeGreaterThanOrEqual(wayThrough);
      }
    }
  });

  it('keeps a way through with a wide margin too', () => {
    const wayThroughMargin = 60;
    const tuning = { ...DEFAULT_TUNING, wayThroughMargin };
    for (const seed of SEEDS) {
      for (const stretch of river(seed, 30, tuning)) {
        expect(widestWayThrough(stretch)).toBeGreaterThanOrEqual(LAUNCH_WIDTH + wayThroughMargin);
      }
    }
  });

  it('lays out the same river for the same seed', () => {
    expect(river(7)).toEqual(river(7));
    expect(river(7)).not.toEqual(river(8));
  });
});
