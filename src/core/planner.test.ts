import { describe, expect, it } from 'vitest';
import { createPlanner, type Stretch } from './planner';
import { BANK_WIDTH, DEFAULT_TUNING, LAUNCH_WIDTH, PX_PER_METRE, type Tuning } from './run';
import { VIEW_WIDTH } from './view';

/** Seeds every many-seed test runs over. */
const SEEDS = Array.from({ length: 200 }, (_, i) => i);

/** The first `count` stretches a planner seeded with `seed` lays out. */
const river = (seed: number, count = 30, tuning: Tuning = DEFAULT_TUNING): Stretch[] => {
  const planner = createPlanner(seed);
  return Array.from({ length: count }, () => planner.next(tuning));
};

/** The widest stretch of water, in px, that no obstacle sprite in `stretch` reaches across its whole length. */
const widestLane = ({ placements }: Stretch): number => {
  const sprites = placements.map(({ x }) => [x - 8, x + 8] as const).sort(([a], [b]) => a - b);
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
        // A 16 px rock sprite, all of it inside the stretch.
        for (const { y } of placements) {
          expect(y - 8).toBeGreaterThanOrEqual(0);
          expect(y + 8).toBeLessThanOrEqual(length);
        }
      }
    }
  });

  it('follows the breather with filler, each leaving an open lane wider than the launch', () => {
    const lane = LAUNCH_WIDTH + DEFAULT_TUNING.laneMargin;
    for (const seed of SEEDS) {
      const [, ...rest] = river(seed);
      for (const stretch of rest) {
        expect(stretch.kind).toBe('filler');
        expect(stretch.placements.length).toBeGreaterThan(0);
        expect(widestLane(stretch)).toBeGreaterThanOrEqual(lane);
      }
    }
  });

  it('keeps an open lane with a wide margin too', () => {
    const tuning = { ...DEFAULT_TUNING, laneMargin: 60 };
    for (const seed of SEEDS) {
      for (const stretch of river(seed, 30, tuning)) {
        expect(widestLane(stretch)).toBeGreaterThanOrEqual(LAUNCH_WIDTH + 60);
      }
    }
  });

  it('lays out the same river for the same seed', () => {
    expect(river(7)).toEqual(river(7));
    expect(river(7)).not.toEqual(river(8));
  });
});
