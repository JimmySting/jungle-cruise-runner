// The placement planner: lays out the river ahead one stretch at a time
// (GLOSSARY.md). Seeded, so the same seed lays out the same river. The run asks
// for the next stretch whenever the river ahead needs one and places what it
// returns; the planner only decides what goes where. Not yet in the glossary:
// "placement planner" is the spec's name (CONTEXT.md, #26).

import { difficultyAt } from './difficulty';
import {
  BANK_WIDTH,
  CRATE_SIZE,
  isMoving,
  CROC_WATER_OVERLAP,
  CROC_WIDTH,
  LAUNCH_WIDTH,
  type ObstacleKind,
  OBSTACLE_TYPES,
  PX_PER_METRE,
  ROW_HEIGHT,
  SNAG_BANK_OVERLAP,
  SNAG_WIDTH,
  type Tuning,
} from './run';
import { mulberry32 } from './random';
import { MAX_VIEW_HEIGHT, type Point, VIEW_WIDTH } from './view';
import { zoneLength, zoneOrder } from './zones';

/** What can be placed on the river. */
export type ObstacleType =
  'rock' | 'snag' | 'log' | 'hippo' | 'duck' | 'croc' | 'whirlpool' | 'reeds' | 'eddy';

/** One of the river's two banks. */
export type Bank = 'left' | 'right';

/** Centre, in native px from the view's left edge, of a sprite `width` px wide lying on `bank` with `overlap` px of it on the bank side of the water's edge. */
const bankX = (bank: Bank, width: number, overlap: number): number =>
  bank === 'left'
    ? BANK_WIDTH - overlap + width / 2
    : VIEW_WIDTH - BANK_WIDTH + overlap - width / 2;

/** Centre of a snag on `bank`, in native px from the view's left edge: its roots over the bank, the rest leaning over the water. */
export const snagX = (bank: Bank): number => bankX(bank, SNAG_WIDTH, SNAG_BANK_OVERLAP);

/** Centre of a crocodile waiting on `bank`, in native px from the view's left edge: its eyes and V-ripple over the water, the rest on the bank. */
export const crocX = (bank: Bank): number =>
  bankX(bank, CROC_WIDTH, CROC_WIDTH - CROC_WATER_OVERLAP);

/** One obstacle the planner put in a stretch. */
export interface Placement {
  /** Which obstacle goes here. */
  readonly type: ObstacleType;
  /** Centre, in native px from the view's left edge. */
  readonly x: number;
  /** Centre, in native px up from the stretch's bottom edge. */
  readonly y: number;
  /** A drifting obstacle's sideways slide, in px/s rightward; none for one that does not drift. */
  readonly slide?: number;
}

/**
 * What a stretch is for: the obstacle-free breather that opens a zone, filler
 * obstacles from the mix around a way through, a lone moving hazard with the
 * stretch to itself, or the leftover empty water before a zone boundary that
 * the next stretch didn't fit in.
 */
export type StretchKind = 'breather' | 'filler' | 'loneMovingHazard' | 'leftover';

/** A length of river laid out as one unit; everything in it sits wholly inside it. */
export interface Stretch {
  /** Which kind of stretch this is. */
  readonly kind: StretchKind;
  /** Native px of river, from its bottom edge up. */
  readonly length: number;
  /** Lowest first. */
  readonly placements: readonly Placement[];
  /** A crate slot, for a filler stretch only: where the repair crate's centre goes, `y` in px up from the stretch's bottom edge, if the run spawns one there. */
  readonly crate?: Point;
}

/** Lays out the river one stretch at a time; the run asks for the next one each time the river ahead needs it. */
export interface Planner {
  /** The stretch after the last one, starting `distance` m down the river, laid out with the current `tuning`, the difficulty curve there and the zone it's in. */
  next(tuning: Tuning, distance: number): Stretch;
}

/** Most a filler row's pitch (one obstacle to the next, centre to centre, in px) strays either side of the density's average, as a share of it. */
const PITCH_SPREAD = 0.5;

/**
 * How far something `height` px tall drifting at `speed` px/s comes down the
 * river while in view, in px: from the tallest view's spawn line until fully
 * below it, at the curve's scroll speed when a stretch starting `distance` m
 * down the river reaches that spawn line, or faster later.
 * shortcut: ignores the warm-up's slower scroll, safe while the opener's breather outlasts it.
 */
const driftInView = (speed: number, height: number, tuning: Tuning, distance: number): number => {
  if (speed <= 0) return 0;
  const spawnLine = MAX_VIEW_HEIGHT + ROW_HEIGHT;
  const scrolled = Math.max(0, distance - spawnLine / PX_PER_METRE);
  return (speed * (spawnLine + height / 2)) / (difficultyAt(scrolled, tuning).scrollSpeed + speed);
};

/** A fresh random seed, for a run that wasn't given one. */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/**
 * A planner that opens every zone (in the zone order dealt from `seed`) with
 * a breather and fills the rest of it with filler; no stretch crosses a zone
 * boundary, and one that would is dropped for leftover empty water up to it;
 * a breather longer than its zone is cut short at the boundary. Filler is one
 * obstacle per row, drawn from the curve's mix times the zone's emphasis, the rows spaced for the
 * curve's density on average but never closer than the tuned minimum gap,
 * every obstacle clear of one way through chosen per stretch. A row that
 * draws a moving type ends its filler there, and that obstacle comes next
 * as a lone moving hazard. A nuisance and a hazard placed one after the
 * other keep the nuisance gap between them, across stretches too. The same
 * stretches for the same seed and distances.
 */
export const createPlanner = (seed: number): Planner => {
  const random = mulberry32(seed);
  const between = (min: number, max: number) => min + random() * Math.max(0, max - min);
  const zones = zoneOrder(seed);
  /** Index of the zone being laid out, and whether its breather is laid yet. */
  let zone = 0;
  let opened = false;
  /** The moving type a filler row drew, due next as a lone moving hazard. */
  let lone: ObstacleType | undefined;
  /** Where the last crate slot went, in px down the river from its start. */
  let lastCrate = -Infinity;
  /** The last obstacle placed: its kind, and its sprite's top in px up from the bottom of the stretch being laid out (negative once behind it). */
  let last: { kind: ObstacleKind; top: number } | undefined;
  /** Lowest a sprite of `type` may start, in px up from the stretch's bottom: the nuisance gap above the last obstacle when that one is of the other kind. */
  const lowestFor = (type: ObstacleType, tuning: Tuning): number =>
    last && last.kind !== OBSTACLE_TYPES[type].kind
      ? last.top + Math.max(0, tuning.nuisanceGap)
      : -Infinity;
  /** Records `type`, its sprite starting `bottom` px up the stretch being laid out, as the last obstacle placed. */
  const recordLast = (type: ObstacleType, bottom: number) => {
    const { kind, height } = OBSTACLE_TYPES[type];
    last = { kind, top: bottom + height };
  };

  /**
   * A lone patrolling hazard: `type`, waiting on a bank drawn from the seed,
   * at the stretch's bottom (or the nuisance gap above the last obstacle) with
   * the minimum row gap of clear water above it. It never leaves its row, so it
   * needs no more.
   */
  const patrolStretch = (type: ObstacleType, tuning: Tuning): Stretch => {
    const { height } = OBSTACLE_TYPES[type];
    const bank: Bank = random() < 0.5 ? 'left' : 'right';
    const bottom = Math.max(0, lowestFor(type, tuning));
    recordLast(type, bottom);
    return {
      kind: 'loneMovingHazard',
      length: bottom + height + Math.max(0, tuning.rowGapMin),
      placements: [{ type, x: crocX(bank), y: bottom + height / 2 }],
    };
  };

  /**
   * A lone drifting hazard: `type` alone at the stretch's top, with clear water
   * below it for all it drifts down the river while in view (on top of the
   * nuisance gap above the last obstacle, if that one is a nuisance), and a slide that
   * keeps it on the water that long (`driftInView`).
   */
  const loneStretch = (type: ObstacleType, tuning: Tuning, distance: number): Stretch => {
    const { width, height, drift, patrol } = OBSTACLE_TYPES[type];
    if (patrol) return patrolStretch(type, tuning);
    const speed = drift ? Math.max(0, tuning[drift.speed]) : 0;
    const slideMax = drift ? Math.max(0, tuning[drift.slide]) : 0;
    const drifted = driftInView(speed, height, tuning, distance);
    // On top of the nuisance gap, so drifting down the river never brings it closer than that.
    const clearWater = drifted + Math.max(0, lowestFor(type, tuning));
    const slide = between(-slideMax, slideMax);
    // Seconds in view, times the slide.
    const sideways = speed > 0 ? (slide * drifted) / speed : 0;
    const x = between(
      BANK_WIDTH + width / 2 + Math.max(0, -sideways),
      VIEW_WIDTH - BANK_WIDTH - width / 2 - Math.max(0, sideways),
    );
    recordLast(type, clearWater);
    return {
      kind: 'loneMovingHazard',
      length: clearWater + height,
      placements: [{ type, x, y: clearWater + height / 2, slide }],
    };
  };

  /**
   * A crate slot for a filler stretch `length` px long starting `distance` m
   * down the river, centred on its way through at `x`, placed from `draw` in
   * [0, 1): high enough that the crate never drifts out of the stretch while
   * in view, so it stays in the way through, clear of every obstacle and
   * nuisance; and the crate gap past the last slot. None where it doesn't fit.
   */
  const crateSlot = (
    tuning: Tuning,
    distance: number,
    length: number,
    x: number,
    draw: number,
  ): Point | undefined => {
    const start = distance * PX_PER_METRE;
    const half = CRATE_SIZE / 2;
    const drifted = driftInView(Math.max(0, tuning.crateDrift), CRATE_SIZE, tuning, distance);
    const lowest = Math.max(
      drifted + half,
      lastCrate + Math.max(0, tuning.crateGap) * PX_PER_METRE - start,
    );
    const highest = length - half;
    if (lowest > highest) return undefined;
    const y = lowest + draw * (highest - lowest);
    lastCrate = start + y;
    return { x, y };
  };

  const filler = (tuning: Tuning, distance: number): Stretch => {
    const { rowGapMin, wayThroughMargin, fillerLength } = tuning;
    const { density, mix } = difficultyAt(distance, tuning);
    const { emphasis } = zones(zone);
    const types = (Object.entries(mix) as [ObstacleType, number][]).map(
      ([type, weight]): [ObstacleType, number] => [type, weight * (emphasis[type] ?? 1)],
    );
    const totalWeight = types.reduce((sum, [, weight]) => sum + weight, 0);
    // No density: the stretch stays empty water.
    if (density <= 0) {
      return { kind: 'filler', length: Math.max(0, fillerLength) * PX_PER_METRE, placements: [] };
    }
    // Pitches spread evenly around the density's average, never below the minimum gap; the spread narrows rather than skews, so the average holds while the minimum allows it.
    const minPitch = ROW_HEIGHT + Math.max(0, rowGapMin);
    const meanPitch = Math.max(minPitch, (100 * PX_PER_METRE) / density);
    const lowPitch = Math.max(minPitch, meanPitch * (1 - PITCH_SPREAD));
    const wayThrough = LAUNCH_WIDTH + Math.max(0, wayThroughMargin);
    const wayLeft = between(BANK_WIDTH, VIEW_WIDTH - BANK_WIDTH - wayThrough);
    // A snag goes on a bank only where its whole sprite stays out of the way through.
    const snagBanks = (['left', 'right'] as const).filter((bank) =>
      bank === 'left'
        ? snagX(bank) + SNAG_WIDTH / 2 <= wayLeft
        : snagX(bank) - SNAG_WIDTH / 2 >= wayLeft + wayThrough,
    );
    /** Where a row's obstacle of `type` goes across the river, from a draw in [0, 1); nothing where it has no room. */
    const xFor = (type: ObstacleType, draw: number): number | undefined => {
      if (type === 'snag') {
        const bank = snagBanks[Math.floor(draw * snagBanks.length)];
        return bank && snagX(bank);
      }
      // Anything else goes in open water, a hippo as if surfaced: its hitbox, not its whole sprite, on the water, and the whole sprite out of the way through.
      const { width, hitboxInset } = OBSTACLE_TYPES[type];
      const halfHitbox = width / 2 - tuning[hitboxInset];
      const minX = BANK_WIDTH + halfHitbox;
      const maxX = VIEW_WIDTH - BANK_WIDTH - halfHitbox;
      const leftRoom = Math.max(0, wayLeft - width / 2 - minX);
      const rightStart = wayLeft + wayThrough + width / 2;
      const rightRoom = Math.max(0, maxX - rightStart);
      if (leftRoom + rightRoom <= 0) return undefined;
      const across = draw * (leftRoom + rightRoom);
      return across < leftRoom ? minX + across : rightStart + (across - leftRoom);
    };
    const placements: Placement[] = [];
    let length = 0;
    do {
      // Always x, then pitch, then type, so a row costs the same three draws whatever the limits.
      const across = random();
      const pitch = between(lowPitch, 2 * meanPitch - lowPitch);
      let pick = random() * totalWeight;
      const type = types.find(([, weight]) => (pick -= weight) < 0)?.[0];
      if (type && isMoving(type)) {
        lone = type;
        break;
      }
      const x = type && xFor(type, across);
      // Nothing in the mix, or no room for the type clear of the way through: the row stays empty water.
      if (type && x !== undefined) {
        // Pushed up the river if it would come too close to the last obstacle.
        length = Math.max(length, lowestFor(type, tuning));
        placements.push({ type, x, y: length + OBSTACLE_TYPES[type].height / 2 });
        recordLast(type, length);
      }
      length += pitch;
    } while (length + minPitch <= fillerLength * PX_PER_METRE);
    // Drawn whether or not a slot fits, so crate tuning never changes the river around it.
    const crate = crateSlot(tuning, distance, length, wayLeft + wayThrough / 2, random());
    return { kind: 'filler', length, placements, ...(crate && { crate }) };
  };

  /** Lays out the next stretch inside the current zone, opening it with its breather. */
  const zoneStretch = (tuning: Tuning, distance: number): Stretch => {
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
      // A filler whose first row drew a moving type is no stretch at all: the lone one comes straight away.
      if (!lone || stretch.length > 0) return stretch;
    }
    const type = lone;
    lone = undefined;
    return loneStretch(type, tuning, distance);
  };

  /** Lays out the next stretch, or the leftover water up to the zone boundary when it doesn't fit before it. */
  const nextStretch = (tuning: Tuning, distance: number): Stretch => {
    const start = distance * PX_PER_METRE;
    // A taller view skips river ahead, maybe past a boundary.
    while (start >= (zone + 1) * zoneLength(tuning)) {
      zone++;
      opened = false;
    }
    const boundary = (zone + 1) * zoneLength(tuning);
    const lastBefore = last && { ...last };
    const lastCrateBefore = lastCrate;
    const stretch = zoneStretch(tuning, distance);
    // A breather always opens its zone, even one tuned longer than the zone.
    if (stretch.kind === 'breather')
      return { ...stretch, length: Math.min(stretch.length, boundary - start) };
    // Float noise from summing stretch lengths never counts as crossing.
    if (start + stretch.length <= boundary + 1e-6) return stretch;
    // Dropped: the next obstacle is measured from the last one actually laid, and a pending lone one is dropped too.
    last = lastBefore;
    lastCrate = lastCrateBefore;
    lone = undefined;
    zone++;
    opened = false;
    return { kind: 'leftover', length: Math.max(0, boundary - start), placements: [] };
  };

  return {
    next: (tuning, distance) => {
      const stretch = nextStretch(tuning, distance);
      if (last) last.top -= stretch.length;
      return stretch;
    },
  };
};
