import { describe, expect, it } from 'vitest';
import { createPlanner, crocX, type ObstacleType, snagX, type Stretch } from './planner';
import {
  BANK_WIDTH,
  CRATE_SIZE,
  DEFAULT_TUNING,
  LAUNCH_WIDTH,
  LOG_SIZE,
  OBSTACLE_TYPES,
  PX_PER_METRE,
  ROW_HEIGHT,
  type Tuning,
} from './run';
import { MAX_VIEW_HEIGHT, VIEW_WIDTH } from './view';
import { DEALT_ZONES, OPENER, zoneOrder } from './zones';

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
    .map(({ type, x }) => {
      const { width } = OBSTACLE_TYPES[type];
      return [x - width / 2, x + width / 2] as const;
    })
    .sort(([a], [b]) => a - b);
  let widest = 0;
  let open = BANK_WIDTH;
  for (const [left, right] of sprites) {
    widest = Math.max(widest, left - open);
    open = Math.max(open, right);
  }
  return Math.max(widest, VIEW_WIDTH - BANK_WIDTH - open);
};

/** Weights that keep the moving types, drifting (logs, the duck) and patrolling (crocodiles), off the river. */
const NO_MOVING = { logWeight: 0, duckWeight: 0, crocWeight: 0 };

/** Default tuning with no moving types. */
const STATIC_ONLY: Tuning = { ...DEFAULT_TUNING, ...NO_MOVING };

/** A steady 100 px/s river with logs as common as rocks from the start, drifting 40 px/s and sliding up to 12 px/s; no ducks or crocodiles. */
const LOGS: Tuning = {
  ...DEFAULT_TUNING,
  startSpeed: 100,
  speedCap: 100,
  speedRamp: 0,
  densityRamp: 0,
  mixRamp: 0,
  logUnlock: 0,
  logDrift: 40,
  logSlide: 12,
  ...NO_MOVING,
  logWeight: 1,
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
      for (const { length, placements } of river(seed, 30, LOGS)) {
        expect(length).toBeGreaterThan(0);
        // The whole sprite inside the stretch.
        for (const { type, y } of placements) {
          const { height } = OBSTACLE_TYPES[type];
          expect(y - height / 2).toBeGreaterThanOrEqual(0);
          expect(y + height / 2).toBeLessThanOrEqual(length);
        }
      }
    }
  });

  it('follows the breather with filler, each leaving a way through wider than the launch', () => {
    const wayThrough = LAUNCH_WIDTH + DEFAULT_TUNING.wayThroughMargin;
    for (const seed of SEEDS) {
      // One zone longer than the 30 stretches, so no boundary interrupts the filler.
      const [, ...rest] = river(seed, 30, { ...STATIC_ONLY, zoneLength: 10_000 });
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
      for (const stretch of river(seed, 30, { ...tuning, ...NO_MOVING })) {
        expect(widestWayThrough(stretch)).toBeGreaterThanOrEqual(LAUNCH_WIDTH + wayThroughMargin);
      }
    }
  });

  describe('snags', () => {
    /** Snags and rocks at equal weight from the start, and no drifting types. */
    const mixed: Tuning = { ...DEFAULT_TUNING, snagUnlock: 0, snagWeight: 1, ...NO_MOVING };

    it('sits every snag on a bank, both banks used', () => {
      const tuning = { ...mixed, rockWeight: 0 };
      const xs = new Set(
        SEEDS.flatMap((seed) => river(seed, 5, tuning).flatMap(({ placements }) => placements)).map(
          ({ type, x }) => {
            expect(type).toBe('snag');
            return x;
          },
        ),
      );
      expect(xs).toEqual(new Set([snagX('left'), snagX('right')]));
      // Each snag's roots over its bank: 18–66 px on the left, 114–162 px on the right.
      expect([snagX('left'), snagX('right')]).toEqual([42, 138]);
    });

    it('lays no snag before its unlock distance', () => {
      // Snags unlock at 500 m; the mix ramp runs from 300 m to 900 m.
      const tuning = { ...mixed, speedRamp: 100, densityRamp: 200, mixRamp: 600, snagUnlock: 500 };
      const snagsFrom = (from: number, to: number) =>
        SEEDS.flatMap((seed) => {
          const planner = createPlanner(seed);
          const snags = [];
          for (let distance = 0; distance < to;) {
            const stretch = planner.next(tuning, distance);
            if (distance >= from)
              snags.push(...stretch.placements.filter(({ type }) => type === 'snag'));
            distance += stretch.length / PX_PER_METRE;
          }
          return snags;
        });
      expect(snagsFrom(0, 500)).toEqual([]);
      expect(snagsFrom(900, 1100).length).toBeGreaterThan(0);
    });

    it.each([
      { what: 'the default margin', wayThroughMargin: DEFAULT_TUNING.wayThroughMargin },
      { what: 'a wide margin', wayThroughMargin: 60 },
    ])('keeps filler’s way through among snags and rocks with $what', ({ wayThroughMargin }) => {
      const tuning = { ...mixed, wayThroughMargin };
      let snags = 0;
      for (const seed of SEEDS) {
        for (const stretch of river(seed, 30, tuning)) {
          snags += stretch.placements.filter(({ type }) => type === 'snag').length;
          expect(widestWayThrough(stretch)).toBeGreaterThanOrEqual(LAUNCH_WIDTH + wayThroughMargin);
        }
      }
      expect(snags).toBeGreaterThan(0);
    });
  });

  describe('hippos', () => {
    /** Hippos and rocks at equal weight from the start. */
    const mixed: Tuning = { ...DEFAULT_TUNING, hippoUnlock: 0, hippoWeight: 1 };

    it('lays no hippo before its unlock distance', () => {
      // Hippos unlock at 500 m; the mix ramp runs from 300 m to 900 m.
      const tuning = { ...mixed, speedRamp: 100, densityRamp: 200, mixRamp: 600, hippoUnlock: 500 };
      const hipposFrom = (from: number, to: number) =>
        SEEDS.flatMap((seed) => {
          const planner = createPlanner(seed);
          const hippos = [];
          for (let distance = 0; distance < to;) {
            const stretch = planner.next(tuning, distance);
            if (distance >= from)
              hippos.push(...stretch.placements.filter(({ type }) => type === 'hippo'));
            distance += stretch.length / PX_PER_METRE;
          }
          return hippos;
        });
      expect(hipposFrom(0, 500)).toEqual([]);
      expect(hipposFrom(900, 1100).length).toBeGreaterThan(0);
    });

    it('keeps filler’s way through clear of surfaced hippos, their hitboxes on the water', () => {
      const tuning = { ...mixed, snagWeight: 0 };
      let hippos = 0;
      for (const seed of SEEDS) {
        for (const stretch of river(seed, 30, tuning)) {
          for (const { type, x } of stretch.placements.filter(({ type }) => type === 'hippo')) {
            hippos++;
            const halfHitbox = OBSTACLE_TYPES[type].width / 2 - tuning.hippoHitboxInset;
            expect(x - halfHitbox).toBeGreaterThanOrEqual(BANK_WIDTH);
            expect(x + halfHitbox).toBeLessThanOrEqual(VIEW_WIDTH - BANK_WIDTH);
          }
          expect(widestWayThrough(stretch)).toBeGreaterThanOrEqual(
            LAUNCH_WIDTH + tuning.wayThroughMargin,
          );
        }
      }
      expect(hippos).toBeGreaterThan(0);
    });
  });

  describe('crocodiles', () => {
    /** Crocodiles as common as rocks from the start, and no drifting types. */
    const crocs: Tuning = { ...STATIC_ONLY, crocUnlock: 0, crocWeight: 1 };
    const stretches = SEEDS.flatMap((seed) => river(seed, 30, crocs));
    const withCroc = stretches.filter(({ placements }) =>
      placements.some(({ type }) => type === 'croc'),
    );

    it('come only alone, in a lone moving hazard stretch, waiting on a bank', () => {
      expect(withCroc.length).toBeGreaterThan(100);
      for (const stretch of withCroc) {
        expect(stretch.kind).toBe('loneMovingHazard');
        expect(stretch.placements).toHaveLength(1);
        expect([crocX('left'), crocX('right')]).toContain(stretch.placements[0]!.x);
      }
    });

    it('wait on either bank, from the seed', () => {
      const xs = new Set(withCroc.map(({ placements }) => placements[0]!.x));
      expect(xs).toEqual(new Set([crocX('left'), crocX('right')]));
    });

    it('never come before their unlock distance', () => {
      const tuning = { ...crocs, crocUnlock: 500 };
      for (const seed of SEEDS) {
        let distance = 0;
        const planner = createPlanner(seed);
        while (distance < 500) {
          const stretch = planner.next(tuning, distance);
          expect(stretch.placements.every(({ type }) => type !== 'croc')).toBe(true);
          distance += stretch.length / PX_PER_METRE;
        }
      }
    });
  });

  describe('nuisances', () => {
    /** Every type as common as every other from the start, so nuisances turn up among every hazard type, on a steady 100 px/s river. */
    const everyType: Tuning = {
      ...DEFAULT_TUNING,
      startSpeed: 100,
      speedCap: 100,
      speedRamp: 0,
      densityRamp: 0,
      mixRamp: 0,
      ...Object.fromEntries(
        Object.keys(OBSTACLE_TYPES).flatMap((type) => [
          [`${type}Unlock`, 0],
          [`${type}Weight`, 1],
        ]),
      ),
    };
    /**
     * Every placement's sprite, laid end to end up the river, `bottom` and `top`
     * in px from the river's start. A drifting one's reaches down by all it
     * gains on the river while in view on the tallest view: from the spawn line
     * until fully below the view, at the scroll plus its drift speed.
     */
    const sprites = (seed: number) => {
      let start = 0;
      return river(seed, 40, everyType).flatMap(({ length, placements }) => {
        const boxes = placements.map(({ type, x, y }) => {
          const { kind, width, height, drift } = OBSTACLE_TYPES[type];
          const top = start + y + height / 2;
          const drifts = drift
            ? (everyType[drift.speed] * (MAX_VIEW_HEIGHT + ROW_HEIGHT + height / 2)) /
              (everyType.startSpeed + everyType[drift.speed])
            : 0;
          const bottom = top - height - drifts;
          return { kind, left: x - width / 2, right: x + width / 2, bottom, top };
        });
        start += length;
        return boxes;
      });
    };
    type Sprite = ReturnType<typeof sprites>[number];
    /** Clear water up or down the river between two sprites, in px; negative where their rows overlap. */
    const rowGap = (a: Sprite, b: Sprite) => Math.max(a.bottom - b.top, b.bottom - a.top);

    it.each(SEEDS)('keep the nuisance gap from every hazard, seed %i', (seed) => {
      const all = sprites(seed);
      const nuisances = all.filter(({ kind }) => kind === 'nuisance');
      expect(nuisances.length).toBeGreaterThan(0);
      for (const nuisance of nuisances) {
        for (const hazard of all.filter(({ kind }) => kind === 'hazard')) {
          // Less a hair for float noise: stretches add up their lengths, the planner measures back from each.
          expect(rowGap(nuisance, hazard)).toBeGreaterThan(everyType.nuisanceGap - 1e-6);
        }
      }
    });

    it.each(SEEDS)('never overlap each other, seed %i', (seed) => {
      const nuisances = sprites(seed).filter(({ kind }) => kind === 'nuisance');
      nuisances.forEach((a, i) => {
        for (const b of nuisances.slice(i + 1)) {
          const apart = a.right <= b.left || b.right <= a.left || rowGap(a, b) >= 0;
          expect(apart).toBe(true);
        }
      });
    });

    it.each([
      { type: 'whirlpool', unlock: 'whirlpoolUnlock' },
      { type: 'reeds', unlock: 'reedsUnlock' },
      { type: 'eddy', unlock: 'eddyUnlock' },
    ] as const)('never put $type before its unlock distance', ({ type: nuisance, unlock }) => {
      const tuning = { ...everyType, [unlock]: 500 };
      for (const seed of SEEDS) {
        let distance = 0;
        const planner = createPlanner(seed);
        while (distance < 500) {
          const stretch = planner.next(tuning, distance);
          expect(stretch.placements.every(({ type }) => type !== nuisance)).toBe(true);
          distance += stretch.length / PX_PER_METRE;
        }
      }
    });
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
      // Two stretches each, so the river stays near `from`; no nuisance gap, which knowingly thins filler below the curve where nuisances and hazards meet.
      const stretches = SEEDS.flatMap((seed) =>
        river(seed, 2, { ...curve, breatherLength: 0, nuisanceGap: 0 }, from),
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
      // Rocks unlock at 500 m, and no snags; the mix ramp runs from 300 m to 900 m.
      const tuning = { ...curve, rockUnlock: 500, snagWeight: 0, mixRamp: 600 };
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

  describe('lone moving hazards', () => {
    /** Every lone moving hazard stretch over many seeds, with the stretch before it. */
    const lones = SEEDS.flatMap((seed) =>
      river(seed, 30, LOGS).flatMap((stretch, i, all) =>
        stretch.kind === 'loneMovingHazard' ? [{ stretch, before: all[i - 1]! }] : [],
      ),
    );
    /**
     * Seconds a log is in view on the tallest view: from the spawn line until
     * fully below the view (436 px), at the scroll plus drift speed (140 px/s).
     */
    const inView =
      (MAX_VIEW_HEIGHT + ROW_HEIGHT + LOG_SIZE / 2) / (LOGS.startSpeed + LOGS.logDrift);
    const halfLog = LOG_SIZE / 2;

    it('come up, alongside filler', () => {
      expect(lones.length).toBeGreaterThan(100);
      expect(lones.some(({ before }) => before.kind === 'filler')).toBe(true);
    });

    it('hold one log and nothing else', () => {
      for (const { stretch } of lones) {
        expect(stretch.placements).toEqual([expect.objectContaining({ type: 'log' })]);
      }
    });

    it('keep clear water below the log for all it gains on the river while in view', () => {
      // The drift speed for the time in view: 124.6 px.
      for (const { stretch } of lones) {
        const [log] = stretch.placements;
        expect(log!.y - halfLog).toBeGreaterThanOrEqual(LOGS.logDrift * inView - 1e-9);
      }
    });

    it('slide the log at most the tuned slide, and keep it on the water while in view', () => {
      const slides = lones.map(({ stretch }) => stretch.placements[0]!.slide ?? 0);
      expect(Math.max(...slides.map(Math.abs))).toBeLessThanOrEqual(12);
      expect(slides.some((slide) => slide > 6) && slides.some((slide) => slide < -6)).toBe(true);
      for (const { stretch } of lones) {
        const { x, slide = 0 } = stretch.placements[0]!;
        for (const at of [x, x + slide * inView]) {
          expect(at - halfLog).toBeGreaterThanOrEqual(BANK_WIDTH);
          expect(at + halfLog).toBeLessThanOrEqual(VIEW_WIDTH - BANK_WIDTH);
        }
      }
    });

    it('never come before their unlock distance', () => {
      const tuning = { ...LOGS, logUnlock: 500 };
      for (const seed of SEEDS) {
        let distance = 0;
        const planner = createPlanner(seed);
        while (distance < 500) {
          const stretch = planner.next(tuning, distance);
          expect(stretch.placements.every(({ type }) => type !== 'log')).toBe(true);
          distance += stretch.length / PX_PER_METRE;
        }
      }
    });
  });

  describe('the rubber duck', () => {
    /** Ducks and logs at their default unlocks and weights, on a steady river whose mix is at full weight once each unlocks. */
    const tuning: Tuning = {
      ...LOGS,
      logUnlock: DEFAULT_TUNING.logUnlock,
      logWeight: DEFAULT_TUNING.logWeight,
      duckUnlock: DEFAULT_TUNING.duckUnlock,
      duckWeight: DEFAULT_TUNING.duckWeight,
    };
    /** Every placement over many seeds, with its stretch's kind and the distance, in m, the stretch starts at. */
    const placements = SEEDS.flatMap((seed) => {
      let distance = 0;
      return river(seed, 60, tuning).flatMap(({ kind, length, placements }) => {
        const at = distance;
        distance += length / PX_PER_METRE;
        return placements.map(({ type }) => ({ kind, type, at }));
      });
    });
    const count = (type: ObstacleType) =>
      placements.filter((placement) => placement.type === type).length;

    it('comes only as a lone moving hazard', () => {
      const ducks = placements.filter(({ type }) => type === 'duck');
      expect(ducks.length).toBeGreaterThan(0);
      for (const { kind } of ducks) expect(kind).toBe('loneMovingHazard');
    });

    it('is rarer than the log at the same distance', () => {
      // Never out ahead of the log, so wherever ducks come, logs can too, and more often.
      const ducks = placements.filter(({ type }) => type === 'duck');
      for (const { at } of ducks) expect(at).toBeGreaterThanOrEqual(DEFAULT_TUNING.logUnlock);
      expect(count('duck')).toBeLessThan(count('log') / 2);
    });

    it('never comes before its unlock distance', () => {
      const unlock = 500;
      const late = { ...tuning, duckWeight: 1, duckUnlock: unlock };
      for (const seed of SEEDS) {
        let distance = 0;
        const planner = createPlanner(seed);
        while (distance < unlock) {
          const stretch = planner.next(late, distance);
          expect(stretch.placements.every(({ type }) => type !== 'duck')).toBe(true);
          distance += stretch.length / PX_PER_METRE;
        }
      }
    });
  });

  describe('crate slots', () => {
    /** Each seed's river, every stretch with where it starts down the river in px, end to end. */
    const rivers = SEEDS.map((seed) => {
      let start = 0;
      return river(seed, 60).map((stretch) => {
        const at = start;
        start += stretch.length;
        return { stretch, start: at };
      });
    });
    const slotted = rivers.flat().filter(({ stretch }) => stretch.crate);

    it('come up, only in filler stretches: never in a breather or a lone moving hazard’s stretch', () => {
      expect(slotted.length).toBeGreaterThan(100);
      for (const { stretch } of slotted) expect(stretch.kind).toBe('filler');
    });

    it('sit in the way through: no obstacle or nuisance sprite reaches the crate’s column', () => {
      for (const { stretch } of slotted) {
        const { x } = stretch.crate!;
        for (const { type, x: at } of stretch.placements) {
          const reach = (OBSTACLE_TYPES[type].width + CRATE_SIZE) / 2;
          expect(Math.abs(at - x)).toBeGreaterThanOrEqual(reach);
        }
      }
    });

    it('keep the crate inside its stretch for all it drifts down the river while in view', () => {
      // A steady 100 px/s scroll plus 20 px/s drift, from the spawn line until fully below the tallest view.
      const steady: Tuning = { ...DEFAULT_TUNING, speedCap: DEFAULT_TUNING.startSpeed };
      const drifted =
        (steady.crateDrift * (MAX_VIEW_HEIGHT + ROW_HEIGHT + CRATE_SIZE / 2)) /
        (steady.startSpeed + steady.crateDrift);
      const slots = SEEDS.flatMap((seed) => river(seed, 60, steady)).filter(({ crate }) => crate);
      expect(slots.length).toBeGreaterThan(100);
      for (const { crate, length } of slots) {
        expect(crate!.y - CRATE_SIZE / 2).toBeGreaterThanOrEqual(drifted - 1e-9);
        expect(crate!.y + CRATE_SIZE / 2).toBeLessThanOrEqual(length);
      }
    });

    it('are at least the crate gap apart', () => {
      for (const laid of rivers) {
        const slots = laid.flatMap(({ stretch, start }) =>
          stretch.crate ? [start + stretch.crate.y] : [],
        );
        for (let i = 1; i < slots.length; i++) {
          expect(slots[i]! - slots[i - 1]!).toBeGreaterThanOrEqual(
            DEFAULT_TUNING.crateGap * PX_PER_METRE - 1e-6,
          );
        }
      }
    });

    it('come back closer together with a shorter crate gap', () => {
      const count = (crateGap: number) =>
        SEEDS.flatMap((seed) => river(seed, 60, { ...DEFAULT_TUNING, crateGap })).filter(
          ({ crate }) => crate,
        ).length;
      expect(count(50)).toBeGreaterThan(count(DEFAULT_TUNING.crateGap));
    });
  });

  describe('zones', () => {
    /** Short zones, so a few dozen stretches cross several boundaries; hippos in the mix from the start. */
    const tuning: Tuning = { ...DEFAULT_TUNING, zoneLength: 200, hippoUnlock: 0 };
    const ZONE_PX = tuning.zoneLength * PX_PER_METRE;
    /** Every stretch over many seeds, with where it starts and ends in px of river, and the index of the zone it starts in. */
    const laid = SEEDS.flatMap((seed) => {
      let start = 0;
      return river(seed, 60, tuning).map((stretch) => {
        const at = start;
        start += stretch.length;
        return { seed, stretch, start: at, end: start, zone: Math.floor(at / ZONE_PX + 1e-9) };
      });
    });

    it('lay out several zones', () => {
      expect(Math.max(...laid.map(({ zone }) => zone))).toBeGreaterThanOrEqual(3);
    });

    it('never let a stretch cross a zone boundary', () => {
      for (const { start, end, zone } of laid) {
        expect(start).toBeGreaterThanOrEqual(zone * ZONE_PX - 1e-6);
        expect(end).toBeLessThanOrEqual((zone + 1) * ZONE_PX + 1e-6);
      }
    });

    it('open every zone with a breather', () => {
      const openers = laid.filter(({ start, zone }) => Math.abs(start - zone * ZONE_PX) < 1e-6);
      expect(openers.length).toBeGreaterThan(SEEDS.length * 3);
      for (const { stretch } of openers) {
        expect(stretch).toEqual({
          kind: 'breather',
          length: DEFAULT_TUNING.breatherLength * PX_PER_METRE,
          placements: [],
        });
      }
    });

    it('cut a breather longer than its zone short at the boundary', () => {
      const long = { ...tuning, breatherLength: 2 * tuning.zoneLength };
      for (const seed of SEEDS.slice(0, 20)) {
        // Every zone is all breather.
        for (const stretch of river(seed, 4, long)) {
          expect(stretch).toEqual({ kind: 'breather', length: ZONE_PX, placements: [] });
        }
      }
    });

    it('lean each zone on its own obstacles: the emphasis multiplies the mix', () => {
      /** Hippos as a share of every obstacle placed in zones named `name`. */
      const hippoShare = (name: string) => {
        const types = laid
          .filter(({ seed, zone }) => zoneOrder(seed)(zone).name === name)
          .flatMap(({ stretch }) => stretch.placements.map(({ type }) => type));
        return types.filter((type) => type === 'hippo').length / types.length;
      };
      const damp = DEALT_ZONES.find(({ emphasis }) => (emphasis.hippo ?? 1) > 1)!;
      expect(hippoShare(damp.name)).toBeGreaterThan(2 * hippoShare(OPENER.name));
    });
  });
});
