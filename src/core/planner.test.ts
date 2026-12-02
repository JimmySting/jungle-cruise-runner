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

/** The first `count` stretches a planner seeded with `seed` lays out, end to end from `from` m. */
const river = (seed: number, count = 30, tuning: Tuning = DEFAULT_TUNING, from = 0): Stretch[] => {
  const planner = createPlanner(seed);
  let distance = from;
  return Array.from({ length: count }, () => {
    const stretch = planner.next(tuning, distance);
    distance += stretch.length / PX_PER_METRE;
    return stretch;
  });
};

/** Obstacles per 100 m over every filler stretch in `stretches`. */
const densityOf = (stretches: Stretch[]): number => {
  const filler = stretches.filter(({ kind }) => kind === 'filler');
  const count = filler.reduce((sum, { placements }) => sum + placements.length, 0);
  const metres = filler.reduce((sum, { length }) => sum + length, 0) / PX_PER_METRE;
  return (count / metres) * 100;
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

  describe('on the difficulty curve', () => {
    // Density 6 per 100 m up to 100 m, rising to 12 by 300 m, with the default minimum gap.
    const curve: Tuning = {
      ...DEFAULT_TUNING,
      speedRamp: 100,
      startDensity: 6,
      densityCap: 12,
      densityRamp: 200,
    };

    it.each([
      { at: 'the start', from: 0, density: 6 },
      { at: 'the density cap', from: 300, density: 12 },
      { at: 'far past the caps', from: 50_000, density: 12 },
    ])('lays filler at the curve’s density from $at', ({ from, density }) => {
      // Two stretches each, so the river stays near `from`.
      const stretches = SEEDS.flatMap((seed) =>
        river(seed, 2, { ...curve, breatherLength: 0 }, from),
      );
      expect(densityOf(stretches)).toBeGreaterThan(density * 0.95);
      expect(densityOf(stretches)).toBeLessThan(density * 1.05);
    });

    it('lays no filler obstacles at a density of 0', () => {
      const tuning = { ...curve, startDensity: 0, densityCap: 0 };
      for (const seed of SEEDS.slice(0, 20)) {
        for (const { length, placements } of river(seed, 5, tuning)) {
          expect(length).toBeGreaterThan(0);
          expect(placements).toEqual([]);
        }
      }
    });

    it('never places a type before its unlock distance', () => {
      // Rocks unlock at 500 m; the mix ramp runs from 300 m to 900 m.
      const tuning = { ...curve, rockUnlock: 500, mixRamp: 600 };
      for (const seed of SEEDS) {
        let distance = 0;
        const planner = createPlanner(seed);
        while (distance < 1000) {
          const stretch = planner.next(tuning, distance);
          if (distance < 500) expect(stretch.placements).toEqual([]);
          distance += stretch.length / PX_PER_METRE;
        }
      }
      // And once unlocked, rocks do come.
      expect(densityOf(SEEDS.flatMap((seed) => river(seed, 2, tuning, 1000)))).toBeGreaterThan(6);
    });
  });
});
