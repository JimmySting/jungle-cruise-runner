// The run: one trip down the river (GLOSSARY.md). Stepped one fixed tick at a
// time by the scene: scrolls the river, counts distance, moves the launch
// inside the Reach, spawns the obstacles the planner lays out and takes hull
// for hits, and spawns repair crates at its crate slots, giving hull back for each one collected.

import { difficultyAt } from './difficulty';
import {
  createPlanner,
  type ObstacleType,
  type Placement,
  type Planner,
  randomSeed,
} from './planner';
import { MIN_VIEW_HEIGHT, type Point, VIEW_WIDTH } from './view';
import { type Zone, ZONE_BLEND_LENGTH, zoneLength, zoneOrder } from './zones';

/** Length of one fixed step, in seconds. */
export const TICK = 1 / 60;

/** Width of each bank in native px; the water between them is 128 px. */
export const BANK_WIDTH = 26;
/** Gap between the view's top edge and the top of the Reach, in native px. */
export const REACH_TOP_MARGIN = 48;

/** Where the launch starts, as a share of the view height up from the bottom. */
const START_HEIGHT = 1 / 4;

/** The launch's sprite size in native px; the Reach keeps all of it on the water. */
export const LAUNCH_WIDTH = 16;
export const LAUNCH_HEIGHT = 24;

/** A rock's sprite is this many native px square. */
export const ROCK_SIZE = 16;

/** A snag's sprite size in native px: a dead tree lying across the river from its bank. */
export const SNAG_WIDTH = 48;
export const SNAG_HEIGHT = 16;
/** How much of a snag's sprite, in native px, sits over its bank: the roots. The rest leans over the water. */
export const SNAG_BANK_OVERLAP = 8;

/** A log's sprite box is this many native px square: room for the log at any angle as it spins. */
export const LOG_SIZE = 24;

/** How a drifting obstacle type moves, as the tuning keys holding each value. */
interface DriftKeys {
  /** Its drift speed (GLOSSARY.md) down the river, on top of the scroll. */
  readonly speed: keyof Tuning;
  /** The most its sideways slide can be. */
  readonly slide: keyof Tuning;
  /** Its spin speed; none for a type that never turns. */
  readonly spin?: keyof Tuning;
}

/** A hippo's sprite size in native px, surfaced or as bubbles. */
export const HIPPO_WIDTH = 24;
export const HIPPO_HEIGHT = 16;

/** The rubber duck's sprite size in native px, seen from above: about the launch's. */
export const DUCK_WIDTH = 16;
export const DUCK_HEIGHT = 20;
/** A crocodile's sprite size in native px, waiting or crossing, drawn crossing rightward. */
export const CROC_WIDTH = 32;
export const CROC_HEIGHT = 16;
/** How much of a waiting crocodile's sprite, in native px, sits over the water: its eyes, snout and V-ripple. The rest is on its bank. */
export const CROC_WATER_OVERLAP = 24;

/** The whirlpool's sprite size in native px: a swirl on the water's surface, seen at the launch's slant. */
export const WHIRLPOOL_WIDTH = 40;
export const WHIRLPOOL_HEIGHT = 24;

/** A patch of reeds' sprite size in native px: plants growing from the water, seen at the launch's slant. */
export const REEDS_WIDTH = 40;
export const REEDS_HEIGHT = 24;

/** The eddy's sprite size in native px: a patch of churned water curling one way, seen at the launch's slant. */
export const EDDY_WIDTH = 40;
export const EDDY_HEIGHT = 24;

/** The repair crate's sprite is this many native px square: it fits the narrowest way through, the launch's width. */
export const CRATE_SIZE = 16;

/** What every obstacle of one type shares. */
export interface ObstacleSpec {
  /** Hazard or nuisance. */
  readonly kind: ObstacleKind;
  /** Sprite size, in native px. */
  readonly width: number;
  readonly height: number;
  /** The tuning key holding how far its hitbox sits inside its sprite on every side, in px. A nuisance's hitbox never hits: it is the area it acts on the launch from. */
  readonly hitboxInset:
    | 'rockHitboxInset'
    | 'snagHitboxInset'
    | 'logHitboxInset'
    | 'hippoHitboxInset'
    | 'duckHitboxInset'
    | 'crocHitboxInset'
    | 'whirlpoolHitboxInset'
    | 'reedsHitboxInset'
    | 'eddyHitboxInset';
  /** How it drifts, for a drifting type; a static one is fixed to the river. */
  readonly drift?: DriftKeys;
  /** Reactive (GLOSSARY.md), for a reactive type: it starts submerged, and surfaces in reply to the launch. */
  readonly reactive?: true;
  /**
   * Patrolling (GLOSSARY.md), for a patrolling type: it waits on its bank, with no
   * hitbox, until it is fully in view and its centre is down to `crocCrossHeight`,
   * then crosses toward the other bank, the way it faces, at `crocSpeed`, never
   * reading the launch. Spent, it stops where it was hit.
   */
  readonly patrol?: true;
  /**
   * For a pulling nuisance: the tuning keys holding its pull toward its centre,
   * in px/s², full on a launch whose hitbox overlaps its own and fading to
   * nothing `reach` px beyond it. Always weaker than full steering
   * (`acceleration`), so the launch can always steer out; inside a slowing
   * nuisance it weakens as much as steering does, so that holds there too.
   */
  readonly pull?: { readonly force: 'whirlpoolPull'; readonly reach: 'whirlpoolReach' };
  /**
   * For a slowing nuisance: the tuning keys holding the share of full steering
   * the launch keeps, from 0 to 1, and the drag it feels instead of its own,
   * as a fraction of its velocity per second, while their hitboxes overlap.
   * Some steering always stays, so the launch can always push through.
   */
  readonly slow?: { readonly steering: 'reedsSteering'; readonly drag: 'reedsDrag' };
  /**
   * For a shoving nuisance: the tuning key holding its sideways shove on the
   * launch, in px/s², while their hitboxes overlap: toward the river's middle,
   * so right from the left half and left from the right. It counts with any
   * pull reaching the launch, so together they never beat full steering either.
   */
  readonly shove?: { readonly force: 'eddyShove' };
}

/** Each obstacle type's kind, sprite size, hitbox inset and, for a drifting type, how it drifts; whether it is reactive or patrolling; and a nuisance's pull, slowing or shove. */
export const OBSTACLE_TYPES: Readonly<Record<ObstacleType, ObstacleSpec>> = {
  rock: { kind: 'hazard', width: ROCK_SIZE, height: ROCK_SIZE, hitboxInset: 'rockHitboxInset' },
  snag: { kind: 'hazard', width: SNAG_WIDTH, height: SNAG_HEIGHT, hitboxInset: 'snagHitboxInset' },
  log: {
    kind: 'hazard',
    width: LOG_SIZE,
    height: LOG_SIZE,
    hitboxInset: 'logHitboxInset',
    drift: { speed: 'logDrift', slide: 'logSlide', spin: 'logSpin' },
  },
  hippo: {
    kind: 'hazard',
    width: HIPPO_WIDTH,
    height: HIPPO_HEIGHT,
    hitboxInset: 'hippoHitboxInset',
    reactive: true,
  },
  duck: {
    kind: 'hazard',
    width: DUCK_WIDTH,
    height: DUCK_HEIGHT,
    hitboxInset: 'duckHitboxInset',
    drift: { speed: 'duckDrift', slide: 'duckSlide' },
  },
  croc: {
    kind: 'hazard',
    width: CROC_WIDTH,
    height: CROC_HEIGHT,
    hitboxInset: 'crocHitboxInset',
    patrol: true,
  },
  whirlpool: {
    kind: 'nuisance',
    width: WHIRLPOOL_WIDTH,
    height: WHIRLPOOL_HEIGHT,
    hitboxInset: 'whirlpoolHitboxInset',
    pull: { force: 'whirlpoolPull', reach: 'whirlpoolReach' },
  },
  reeds: {
    kind: 'nuisance',
    width: REEDS_WIDTH,
    height: REEDS_HEIGHT,
    hitboxInset: 'reedsHitboxInset',
    slow: { steering: 'reedsSteering', drag: 'reedsDrag' },
  },
  eddy: {
    kind: 'nuisance',
    width: EDDY_WIDTH,
    height: EDDY_HEIGHT,
    hitboxInset: 'eddyHitboxInset',
    shove: { force: 'eddyShove' },
  },
};

/** Whether `type` moves on its own, drifting or patrolling: the planner gives each one a lone moving hazard stretch. */
export const isMoving = (type: ObstacleType): boolean => {
  const { drift, patrol } = OBSTACLE_TYPES[type];
  return drift !== undefined || patrol === true;
};

/**
 * A filler row's height, in native px: the tallest static or reactive type's
 * sprite, since moving types never sit in filler rows. Also the spawn line's margin above the
 * view, which hides any obstacle up to twice as tall.
 */
export const ROW_HEIGHT = Math.max(
  ...(Object.keys(OBSTACLE_TYPES) as ObstacleType[])
    .filter((type) => !isMoving(type))
    .map((type) => OBSTACLE_TYPES[type].height),
);

/** Hull at the start of every run. */
export const START_HULL = 3;

/** Values that set the run's feel, tuned on phones. */
export interface Tuning {
  /** Difficulty curve: scroll speed at the start of a run, in native px per second. */
  startSpeed: number;
  /** Difficulty curve: the most scroll speed rises to, in native px per second. */
  speedCap: number;
  /** Difficulty curve: metres from the start over which scroll speed ramps up to its cap. */
  speedRamp: number;
  /** Difficulty curve: density at the start of a run, in obstacles per 100 m. */
  startDensity: number;
  /** Difficulty curve: the most density rises to, in obstacles per 100 m. */
  densityCap: number;
  /** Difficulty curve: metres after speed caps over which density ramps up to its cap. */
  densityRamp: number;
  /** Difficulty curve: metres after density caps over which the mix ramps to its full weights. */
  mixRamp: number;
  /** Mix: distance in metres from which rocks can appear; 0 is from the start, at full weight. */
  rockUnlock: number;
  /** Mix: the rock's base weight, relative to other obstacle types. */
  rockWeight: number;
  /** Mix: distance in metres from which snags can appear; 0 is from the start, at full weight. */
  snagUnlock: number;
  /** Mix: the snag's base weight, relative to other obstacle types. */
  snagWeight: number;
  /** Mix: distance in metres from which logs can appear; 0 is from the start, at full weight. */
  logUnlock: number;
  /** Mix: the log's base weight, relative to other obstacle types. */
  logWeight: number;
  /** A log's drift speed (GLOSSARY.md): how much faster than the scroll it comes down the river, in px/s. */
  logDrift: number;
  /** Most a log's sideways slide can be, either way, in px/s. */
  logSlide: number;
  /** A log's spin speed, in radians per second, turning the way it slides. */
  logSpin: number;
  /** Mix: distance in metres from which hippos can appear; 0 is from the start, at full weight. */
  hippoUnlock: number;
  /** Mix: the hippo's base weight, relative to other obstacle types. */
  hippoWeight: number;
  /** Mix: distance in metres from which the rubber duck can appear; 0 is from the start, at full weight. */
  duckUnlock: number;
  /** Mix: the duck's base weight, relative to other obstacle types; low, since it's the gag obstacle. */
  duckWeight: number;
  /** The duck's drift speed (GLOSSARY.md): how much faster than the scroll it comes down the river, in px/s. */
  duckDrift: number;
  /** Most the duck's sideways slide can be, either way, in px/s. */
  duckSlide: number;
  /** Mix: distance in metres from which crocodiles can appear; 0 is from the start, at full weight. */
  crocUnlock: number;
  /** Mix: the crocodile's base weight, relative to other obstacle types. */
  crocWeight: number;
  /** A crossing crocodile's speed across the river, in px/s. */
  crocSpeed: number;
  /**
   * How far up from the view's bottom edge, in px, a crocodile's centre comes
   * down to before it stops waiting and crosses: measured from the bottom, so
   * a taller view sees the same river, only further ahead. It always waits
   * until fully in view, so on a view too short for this it crosses on arrival.
   */
  crocCrossHeight: number;
  /** Mix: distance in metres from which whirlpools can appear; 0 is from the start, at full weight. */
  whirlpoolUnlock: number;
  /** Mix: the whirlpool's base weight, relative to other obstacle types. */
  whirlpoolWeight: number;
  /** A whirlpool's full pull on the launch toward its centre, in px/s², once their hitboxes overlap; kept below `acceleration`, full steering. */
  whirlpoolPull: number;
  /** How far, in px, a whirlpool's pull reaches past its hitbox, fading evenly from full at its edge to nothing here. */
  whirlpoolReach: number;
  /** Mix: distance in metres from which reeds can appear; 0 is from the start, at full weight. */
  reedsUnlock: number;
  /** Mix: the reeds' base weight, relative to other obstacle types. */
  reedsWeight: number;
  /** Share of full steering the launch keeps while its hitbox overlaps reeds', from 0 to 1; above 0 so it can always push through. */
  reedsSteering: number;
  /** Fraction of the launch's own velocity bled off per second while its hitbox overlaps reeds', in place of `drag`; heavier than it. */
  reedsDrag: number;
  /** Mix: distance in metres from which eddies can appear; 0 is from the start, at full weight. */
  eddyUnlock: number;
  /** Mix: the eddy's base weight, relative to other obstacle types. */
  eddyWeight: number;
  /** An eddy's sideways shove on the launch, in px/s², while their hitboxes overlap; kept below `acceleration`, full steering. */
  eddyShove: number;
  /**
   * Shortest clear water, in px, between a nuisance's sprite and a hazard's on
   * the next row either way, so a launch pulled or shoved off line, or slowed, has room to steer
   * clear. Below `rowGapMin` it changes nothing.
   */
  nuisanceGap: number;
  /** The repair crate's drift speed (GLOSSARY.md): how much faster than the scroll it comes down the river, in px/s. */
  crateDrift: number;
  /** Shortest distance between one crate slot and the next, in metres, so repairs stay rare. */
  crateGap: number;
  /** How fast full steering speeds the launch up, in px/s², on open water; a slowing nuisance keeps only a share of it. */
  acceleration: number;
  /** Fraction of the launch's own velocity bled off per second, on open water; a slowing nuisance's drag replaces it. */
  drag: number;
  /** Most the launch's own speed can be, in px/s. The current comes on top. */
  topSpeed: number;
  /** Current: the river's push on the launch toward the bottom of the screen, in px/s. */
  current: number;
  /** Share of the launch's speed into an edge of the Reach that it bounces back with. */
  bankBounce: number;
  /** Drag steering: launch px of target offset per px of thumb movement. */
  dragGain: number;
  /** Drag steering: how far, in px, the launch must be from its target for full steering. */
  fullSteerDistance: number;
  /** Gap between the view's bottom edge and the bottom of the Reach, in px: room for a thumb below the launch. */
  reachBottomMargin: number;
  /** How far the launch's hitbox sits inside its 16×24 sprite on every side, in px. */
  launchHitboxInset: number;
  /** How far a rock's hitbox sits inside its 16×16 sprite on every side, in px. */
  rockHitboxInset: number;
  /** How far a snag's hitbox sits inside its 48×16 sprite on every side, in px. */
  snagHitboxInset: number;
  /** How far a log's hitbox sits inside its 24×24 sprite box on every side, in px; at 8 it stays within the 10 px thick log but for its corners at 45°. */
  logHitboxInset: number;
  /** How far a surfaced hippo's hitbox sits inside its 24×16 sprite on every side, in px. */
  hippoHitboxInset: number;
  /**
   * A hippo's tell distance, in px: the clear water between the launch's sprite
   * and the bubbles above it, at least, for the hippo to surface on lining up.
   */
  hippoTellDistance: number;
  /**
   * Width of the strip of river a hippo watches, in px, centred on it: the
   * launch lines up with it when its hitbox overlaps the strip. 360 or more
   * covers the whole river from any spot.
   */
  hippoLineUpWidth: number;
  /** How far the duck's hitbox sits inside its 16×20 sprite on every side, in px. */
  duckHitboxInset: number;
  /** How far a crocodile's hitbox sits inside its 32×16 sprite on every side, in px. */
  crocHitboxInset: number;
  /** How far a whirlpool's hitbox, the area it pulls the launch from, sits inside its 40×24 sprite on every side, in px. */
  whirlpoolHitboxInset: number;
  /** How far reeds' hitbox, the area they slow the launch in, sits inside their 40×24 sprite on every side, in px. */
  reedsHitboxInset: number;
  /** How far an eddy's hitbox, the area it shoves the launch in, sits inside its 40×24 sprite on every side, in px. */
  eddyHitboxInset: number;
  /**
   * Shortest clear water between one filler row's obstacle and the next, in px,
   * however dense the curve gets; so density tops out near 800 ÷ (`ROW_HEIGHT` + this) per 100 m.
   */
  rowGapMin: number;
  /** Seconds the warm-up takes to bring the scroll from 0 up to the curve's scroll speed. */
  warmupDuration: number;
  /** Length of the breather that opens every zone, in metres: obstacle-free river from the zone's start (the opener's from the spawn line, `ROW_HEIGHT` above the view's top edge, at the start). */
  breatherLength: number;
  /** Length of every zone, in metres; at least 1. */
  zoneLength: number;
  /** A filler stretch adds rows until another would take it past this many metres. */
  fillerLength: number;
  /** Clear water beyond the launch's width that a filler stretch's way through keeps, in px. */
  wayThroughMargin: number;
  /** Hitstop: seconds the whole run freezes on a hit. */
  hitstopDuration: number;
  /** Grace period: seconds after a hit's hitstop when no obstacle can hit the launch. */
  graceDuration: number;
  /** Knockback: the launch's own speed straight after a hit, away from the obstacle, in px/s. */
  knockbackSpeed: number;
  /** Sinking beat: seconds from the third hit to the incident report; the scroll slows to a stop over it. */
  sinkingBeatDuration: number;
  /** Input lockout: seconds after the incident report appears when Again is ignored. */
  reportLockout: number;
}

/** Committed defaults; final values come from phone testing. */
export const DEFAULT_TUNING: Readonly<Tuning> = {
  startSpeed: 100,
  speedCap: 180,
  speedRamp: 600,
  startDensity: 9,
  densityCap: 12,
  densityRamp: 600,
  mixRamp: 600,
  rockUnlock: 0,
  rockWeight: 1,
  snagUnlock: 300,
  snagWeight: 0.5,
  logUnlock: 1200,
  logWeight: 0.5,
  logDrift: 40,
  logSlide: 12,
  logSpin: 1,
  hippoUnlock: 1500,
  hippoWeight: 0.5,
  duckUnlock: 1200,
  duckWeight: 0.1,
  duckDrift: 30,
  duckSlide: 8,
  crocUnlock: 1800,
  crocWeight: 0.5,
  crocSpeed: 50,
  crocCrossHeight: 240,
  whirlpoolUnlock: 600,
  whirlpoolWeight: 0.4,
  whirlpoolPull: 185,
  whirlpoolReach: 32,
  reedsUnlock: 900,
  reedsWeight: 0.4,
  reedsSteering: 0.15,
  reedsDrag: 15,
  eddyUnlock: 1200,
  eddyWeight: 0.4,
  eddyShove: 185,
  nuisanceGap: 64,
  crateDrift: 20,
  crateGap: 250,
  acceleration: 195,
  drag: 2.2,
  topSpeed: 120,
  current: 35,
  bankBounce: 0.3,
  dragGain: 1.2,
  fullSteerDistance: 20,
  reachBottomMargin: 32,
  launchHitboxInset: 2,
  rockHitboxInset: 3,
  snagHitboxInset: 3,
  logHitboxInset: 8,
  hippoHitboxInset: 4,
  hippoTellDistance: 72,
  hippoLineUpWidth: 48,
  duckHitboxInset: 3,
  crocHitboxInset: 4,
  whirlpoolHitboxInset: 2,
  reedsHitboxInset: 2,
  eddyHitboxInset: 2,
  rowGapMin: 40,
  warmupDuration: 1.5,
  breatherLength: 30,
  zoneLength: 400,
  fillerLength: 50,
  wayThroughMargin: 16,
  hitstopDuration: 0.06,
  graceDuration: 1,
  knockbackSpeed: 95,
  sinkingBeatDuration: 1.6,
  reportLockout: 0.6,
};

/** Native px of scroll per metre of distance. */
export const PX_PER_METRE = 8;

/** Steering input, each axis -1..1. `y` is +1 for up-screen. */
export interface Steer {
  x: number;
  y: number;
}

/**
 * Drag steering (GLOSSARY.md): one thumb held down. The launch steers toward
 * where it was at touch-down plus the thumb's movement since, times the drag gain.
 */
export interface Drag {
  /** The launch's centre when the thumb went down. */
  readonly launch: Point;
  /** The thumb when it went down. */
  readonly from: Point;
  /** The thumb now. */
  readonly to: Point;
}

/** The launch's centre and its own velocity (not counting the current), in native px and px/s. */
export interface Launch {
  /** From the view's left edge. */
  readonly x: number;
  /** Up from the view's bottom edge, so a view-height change never moves it. */
  readonly y: number;
  /** Own velocity, rightward. */
  readonly vx: number;
  /** Own velocity, up-screen. The current is a separate push on top of it. */
  readonly vy: number;
}

/** Hazard or nuisance (GLOSSARY.md): whether touching it costs hull. */
export type ObstacleKind = 'hazard' | 'nuisance';

/** An obstacle on the river: its centre and sprite size, in native px, `y` up from the view's bottom edge. */
export interface Obstacle {
  /** Which obstacle this is; for a hazard, it picks the Cause. */
  readonly type: ObstacleType;
  /** Whether touching it costs hull. */
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** How far it has turned, in radians clockwise as drawn: a log's spin, or π for a crocodile facing left from the right bank or an eddy shoving left from the river's right half; 0 for the rest. */
  readonly angle: number;
  /** Spent (GLOSSARY.md): it has hit the launch, and from then on is only scenery. */
  readonly spent: boolean;
  /** A reactive obstacle still under water: it shows only bubbles, its tell, and has no hitbox. Always false for the rest. */
  readonly submerged: boolean;
  /** A patrolling obstacle that has left its bank. Until then it waits there showing its tell, with no hitbox. Always false for the rest. */
  readonly crossing: boolean;
}

/** What kind of hazard something was; picks its Cause on the incident report. Every obstacle type but the nuisances. */
export type HazardType = Exclude<ObstacleType, 'whirlpool' | 'reeds' | 'eddy'>;

/** Whether `type` is a hazard, so it can hit and be a Cause. */
const isHazard = (type: ObstacleType): type is HazardType => OBSTACLE_TYPES[type].kind === 'hazard';

/** Something that happened during a step. */
export type RunEvent =
  /** A hazard's hitbox touched the launch's: one hull gone. `at` is the middle of the overlap. */
  | { readonly type: 'hit'; readonly at: Point; readonly hull: number }
  /** Close shave (GLOSSARY.md): sprites overlapped, hitboxes didn't. Once per obstacle per pass. */
  | { readonly type: 'closeShave' }
  /** The third hit, straight after its `hit` event: the run is sunk. `hazard` dealt it, so it is the Cause. */
  | { readonly type: 'sunk'; readonly hazard: HazardType }
  /** The launch met a bank at `BUMP_MIN_SPEED` or more. Harmless; it only bounces. */
  | { readonly type: 'bump' }
  /** The river entered `zone`: the opener on the first step, then each zone boundary as it reaches the spawn line. */
  | { readonly type: 'zoneEntry'; readonly zone: Zone }
  /** The launch collected a repair crate: one hull back, never above `START_HULL`, with the hull now. */
  | { readonly type: 'collect'; readonly hull: number };

export interface Run {
  /** Total river scrolled since the start, in native px. */
  readonly scroll: number;
  /**
   * Distance (GLOSSARY.md) in metres, fractional: the scroll ÷ `PX_PER_METRE`.
   * Only the river's scroll counts, never the launch's own movement. Final
   * from the tick the run sinks: the scroll that slows to a stop after never counts.
   */
  readonly distance: number;
  /** Whether the third hit has sunk the launch. From then on steering is ignored and nothing hits. */
  readonly sunk: boolean;
  readonly launch: Launch;
  /** Hull left, from `START_HULL` down to 0. */
  readonly hull: number;
  /** Obstacles on the river, lowest first once spawned; those fully below the view are gone. */
  readonly obstacles: readonly Obstacle[];
  /** Repair crates' centres on the river, `CRATE_SIZE` square, lowest first; collected ones and those fully below the view are gone. */
  readonly crates: readonly Point[];
  /** What happened during the last step. */
  readonly events: readonly RunEvent[];
  /** The zone the river last entered (see the `zoneEntry` event); the opener until then. */
  readonly zone: Zone;
  /** How far the water and bank colours have blended from the last zone's into `zone`'s, from 0 at its entry to 1 once `ZONE_BLEND_LENGTH` px have scrolled; 1 for the opener. */
  readonly zoneBlend: number;
  /** Seconds of hitstop left; while above 0 a step does nothing but count it down. */
  readonly hitstopRemaining: number;
  /** Seconds of grace period left; while above 0 no obstacle can hit the launch. */
  readonly graceRemaining: number;
  /** Advances the run by one `TICK`, steering with `keys`, or with the `touch` drag instead while there is one. */
  step(keys?: Steer, touch?: Drag): void;
  /** Moves the top of the Reach for a new view height; the launch keeps its distance from the bottom. */
  setViewHeight(viewHeight: number): void;
  /** Changes the given tuning values from the next step on, mid-run; the rest keep theirs. */
  setTuning(tuning: Partial<Tuning>): void;
}

export interface RunOptions {
  /** Height of the view in native px; sets the top of the Reach. */
  viewHeight?: number;
  tuning?: Partial<Tuning>;
  /** Deals the zone order, and lays out the river unless `planner` is given; a fresh random seed if left out. */
  seed?: number;
  /** Lays out the river; a planner from `seed` if left out. */
  planner?: Planner;
}

/** A box by its edges, `bottom` and `top` up from the view's bottom edge. */
interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** The box `width` × `height` around (x, y), shrunk by `inset` on every side. */
const boxAround = (x: number, y: number, width: number, height: number, inset = 0): Box => ({
  left: x - width / 2 + inset,
  right: x + width / 2 - inset,
  bottom: y - height / 2 + inset,
  top: y + height / 2 - inset,
});

/** The clear distance between two boxes, in px; 0 where they touch or overlap. */
const boxGap = (a: Box, b: Box): number =>
  Math.hypot(
    Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.bottom - b.top, b.bottom - a.top),
  );

/** Where two boxes overlap, or nothing where they only touch or are apart. */
const overlap = (a: Box, b: Box): Box | undefined => {
  const box = {
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
    top: Math.min(a.top, b.top),
  };
  return box.left < box.right && box.bottom < box.top ? box : undefined;
};

/** An obstacle as the run keeps it: the obstacle it shows, plus what only the run needs. */
interface RiverObstacle {
  obstacle: { -readonly [K in keyof Obstacle]: Obstacle[K] };
  /** Where the obstacle sits on the river: the scroll at which its centre is on the view's bottom edge. */
  riverY: number;
  /** How far it has drifted down the river since it spawned, in native px; 0 for one that does not drift. */
  drifted: number;
  /** Its sideways slide, in px/s rightward; 0 for one that does not drift. */
  slide: number;
  /** Whether the sprites overlap in a pass that hasn't hit yet; ending it so is a close shave. */
  shaving: boolean;
  /** Whether the hitboxes overlapped during the grace period this pass, which rules out a close shave. */
  graced: boolean;
}

/** A repair crate, or a slot for one, as the run keeps it: its centre's `x`, and where its centre sits on the river (the scroll at which it is on the view's bottom edge). */
interface RiverCrate {
  x: number;
  riverY: number;
}

/** The box around an obstacle's sprite, or its hitbox with the inset. */
const obstacleBox = ({ x, y, width, height }: Obstacle, inset = 0): Box =>
  boxAround(x, y, width, height, inset);

/**
 * Slowest the launch can meet a bank, in px/s across it, and still bump. Held
 * against a bank it touches again every few ticks at a crawl, well under this.
 */
export const BUMP_MIN_SPEED = 20;
/**
 * Seconds after a bump when the launch can't bump again. The bank bounce sends
 * it back out, and held into the bank it comes straight back in fast enough to
 * bump, so this keeps one meeting with a bank to one bump.
 */
export const BUMP_COOLDOWN = 0.4;

/**
 * Clamps one axis inside [min, max]. Speed into a wall turns back out, weakened
 * by `bounce`; speed already heading away is kept, so the launch can steer off
 * a wall the current is pressing it against.
 */
const softWalls = (
  position: number,
  speed: number,
  min: number,
  max: number,
  bounce: number,
): [number, number] => {
  if (position < min) return [min, speed < 0 ? -speed * bounce : speed];
  if (position > max) return [max, speed > 0 ? -speed * bounce : speed];
  return [position, speed];
};

const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

/** A timer, in seconds, one `TICK` further down; float noise left at the end counts as done. */
const countDown = (seconds: number) => (seconds - TICK > 1e-9 ? seconds - TICK : 0);

export const createRun = ({
  viewHeight = MIN_VIEW_HEIGHT,
  tuning = {},
  seed = randomSeed(),
  planner = createPlanner(seed),
}: RunOptions = {}): Run => {
  const zones = zoneOrder(seed);
  /** Index of the zone the river last entered, -1 before the first step; and the scroll, in px, it entered at. */
  let zoneIndex = -1;
  let zoneEnteredAt = 0;
  let feel: Tuning = { ...DEFAULT_TUNING, ...tuning };
  // The Reach, as limits on the launch's centre.
  const left = BANK_WIDTH + LAUNCH_WIDTH / 2;
  const right = VIEW_WIDTH - BANK_WIDTH - LAUNCH_WIDTH / 2;
  const bottomFor = (margin: number) => margin + LAUNCH_HEIGHT / 2;
  let bottom = bottomFor(feel.reachBottomMargin);
  const topFor = (height: number) => height - REACH_TOP_MARGIN - LAUNCH_HEIGHT / 2;
  let top = topFor(viewHeight);
  let scroll = 0;
  /** Seconds stepped since the start, for the warm-up. */
  let elapsed = 0;
  /** Obstacles spawn this far up from the view's bottom edge: the tallest one's height above its top edge, out of sight. */
  const spawnLineFor = (height: number) => height + ROW_HEIGHT;
  let spawnLine = spawnLineFor(viewHeight);
  /** The view's top edge, in native px up from its bottom edge. */
  let viewTop = viewHeight;
  let hull = START_HULL;
  let hitstop = 0;
  let grace = 0;
  let events: RunEvent[] = [];
  /** Distance at the sinking tick, once sunk. */
  let finalDistance: number | undefined;
  /** The scroll speed at the moment the sinking beat began slowing it, and seconds slowed since. */
  let sinkSpeed: number | undefined;
  let sinkElapsed = 0;
  /** Seconds until the launch can bump a bank again. */
  let bumpCooldown = 0;
  let river: RiverObstacle[] = [];
  /** The obstacles as the run shows them, in `river`'s order. */
  let obstacles: Obstacle[] = [];
  /** River position of the next stretch's bottom edge; the first starts at the spawn line. */
  let nextStretch = spawnLine;
  /** Planned obstacles not yet at the spawn line, lowest first. */
  let planned: { placement: Placement; riverY: number }[] = [];
  /** Crate slots not yet at the spawn line, lowest first. */
  let plannedCrates: RiverCrate[] = [];
  /** Crates on the river, lowest first: drifting moves each one's `riverY` down. */
  let floating: RiverCrate[] = [];
  /** The crates as the run shows them, in `floating`'s order. */
  let crates: Point[] = [];
  const showCrates = () => {
    crates = floating.map(({ x, riverY }) => ({ x, y: riverY - scroll }));
  };
  const launch = { x: VIEW_WIDTH / 2, y: Math.round(viewHeight * START_HEIGHT), vx: 0, vy: 0 };
  /** Steers in proportion to how far the launch is from the drag's target, full at `fullSteerDistance`. */
  const steerToward = ({ launch: start, from, to }: Drag): Steer => {
    const { dragGain, fullSteerDistance } = feel;
    return {
      x: clampUnit((start.x + (to.x - from.x) * dragGain - launch.x) / fullSteerDistance),
      y: clampUnit((start.y + (to.y - from.y) * dragGain - launch.y) / fullSteerDistance),
    };
  };
  /** The box around the launch's sprite, or its hitbox with the inset. */
  const launchBox = (inset = 0) =>
    boxAround(launch.x, launch.y, LAUNCH_WIDTH, LAUNCH_HEIGHT, inset);
  /** Enters each zone whose boundary has reached the spawn line, plans stretches until the river reaches it, then adds every planned obstacle that has reached it. */
  const spawnObstacles = () => {
    // The opener on the first step, then each boundary as it reaches the spawn line, like the obstacles.
    while (zoneIndex < 0 || (zoneIndex + 1) * zoneLength(feel) - scroll <= spawnLine) {
      zoneIndex++;
      zoneEnteredAt = scroll;
      events.push({ type: 'zoneEntry', zone: zones(zoneIndex) });
    }
    while (nextStretch - scroll <= spawnLine) {
      const { length, placements, crate } = planner.next(feel, nextStretch / PX_PER_METRE);
      for (const placement of placements) {
        planned.push({ placement, riverY: nextStretch + placement.y });
      }
      if (crate) plannedCrates.push({ x: crate.x, riverY: nextStretch + crate.y });
      nextStretch += length;
    }
    let due = 0;
    while (due < planned.length && planned[due]!.riverY - scroll <= spawnLine) due++;
    for (const { placement, riverY } of planned.splice(0, due)) {
      const { kind, reactive, patrol, shove, width, height } = OBSTACLE_TYPES[placement.type];
      river.push({
        obstacle: {
          type: placement.type,
          kind,
          x: placement.x,
          y: riverY - scroll,
          width,
          height,
          // A crocodile on the right bank faces left, across the river; an eddy on the right half shoves left, to the middle.
          angle: (patrol || shove) && placement.x > VIEW_WIDTH / 2 ? Math.PI : 0,
          spent: false,
          submerged: reactive === true,
          crossing: false,
        },
        riverY,
        drifted: 0,
        slide: placement.slide ?? 0,
        shaving: false,
        graced: false,
      });
    }
    // A slot spawns a crate only while hull is down; otherwise it stays empty water.
    while (plannedCrates.length > 0 && plannedCrates[0]!.riverY - scroll <= spawnLine) {
      const slot = plannedCrates.shift()!;
      if (hull < START_HULL) floating.push(slot);
    }
  };

  /** Moves the obstacles with the river, drifting and crossing ones on top of it, and drops those fully below the view. */
  const moveObstacles = () => {
    for (const entry of river) {
      const { obstacle } = entry;
      const { drift, patrol } = OBSTACLE_TYPES[obstacle.type];
      if (drift) {
        entry.drifted += feel[drift.speed] * TICK;
        obstacle.x += entry.slide * TICK;
        if (drift.spin) obstacle.angle += (entry.slide < 0 ? -1 : 1) * feel[drift.spin] * TICK;
      }
      obstacle.y = entry.riverY - entry.drifted - scroll;
      // Crossing goes by where its row is in the view, never by the launch; it carries on off the far side.
      obstacle.crossing ||=
        patrol === true &&
        obstacle.y <= feel.crocCrossHeight &&
        obstacleBox(obstacle).top <= viewTop;
      if (obstacle.crossing && !obstacle.spent) {
        obstacle.x += Math.cos(obstacle.angle) * Math.max(0, feel.crocSpeed) * TICK;
      }
    }
    // Filtered, not cut from the front: a drifting obstacle can leave the view before one spawned earlier.
    river = river.filter(({ obstacle }) => obstacle.y + obstacle.height / 2 >= 0);
    obstacles = river.map(({ obstacle }) => obstacle);
    // Crates drift like a drifting obstacle, without the slide.
    for (const crate of floating) crate.riverY -= Math.max(0, feel.crateDrift) * TICK;
    floating = floating.filter(({ riverY }) => riverY - scroll + CRATE_SIZE / 2 >= 0);
    showCrates();
  };

  /** Checks each live obstacle against the launch: a hit, a touch in grace, or a close shave; surfaces a submerged one lined up with it. */
  const checkObstacles = () => {
    const sprite = launchBox();
    const hitbox = launchBox(feel.launchHitboxInset);
    for (const entry of river) {
      const { obstacle } = entry;
      // Spent obstacles are scenery, a waiting crocodile is only its tell, and a nuisance only acts on the drift model: no hit, no close shave, nothing in the way.
      if (
        !isHazard(obstacle.type) ||
        obstacle.spent ||
        (OBSTACLE_TYPES[obstacle.type].patrol && !obstacle.crossing)
      ) {
        continue;
      }
      const inset = feel[OBSTACLE_TYPES[obstacle.type].hitboxInset];
      if (obstacle.submerged) {
        // Surfaces only once its bubbles are all in view, so they always show first, and only with the launch a tell distance below or more, so it never rises on top of it; nothing to hit until then.
        const halfStrip = Math.max(0, feel.hippoLineUpWidth) / 2;
        const linedUp =
          obstacle.x - halfStrip < hitbox.right && hitbox.left < obstacle.x + halfStrip;
        const { top, bottom } = obstacleBox(obstacle);
        const inView = top <= viewTop;
        if (inView && linedUp && bottom - sprite.top >= feel.hippoTellDistance) {
          obstacle.submerged = false;
        }
        continue;
      }
      const contact = overlap(hitbox, obstacleBox(obstacle, inset));
      if (contact && grace > 0) {
        // Grace: the obstacle stays live, and hits if it's still there when grace ends.
        entry.graced = true;
      } else if (contact) {
        obstacle.spent = true;
        hitstop = feel.hitstopDuration;
        hull = Math.max(0, hull - 1);
        const at = { x: (contact.left + contact.right) / 2, y: (contact.bottom + contact.top) / 2 };
        events.push({ type: 'hit', at, hull });
        if (hull === 0) {
          // The third hit sinks the run: no knockback, no grace, and the distance is final.
          finalDistance = scroll / PX_PER_METRE;
          launch.vx = 0;
          launch.vy = 0;
          events.push({ type: 'sunk', hazard: obstacle.type });
          return;
        }
        grace = feel.graceDuration;
        // Knockback: away from the obstacle's centre, straight down if the centres meet.
        const dx = launch.x - obstacle.x;
        const dy = launch.y - obstacle.y;
        const length = Math.hypot(dx, dy);
        launch.vx = length > 0 ? (dx / length) * feel.knockbackSpeed : 0;
        launch.vy = length > 0 ? (dy / length) * feel.knockbackSpeed : -feel.knockbackSpeed;
      } else if (overlap(sprite, obstacleBox(obstacle))) {
        entry.shaving = true;
      } else {
        // A pass that ends without a hit, and without a touch in grace, was a close shave; the next pass can be one again.
        if (entry.shaving && !entry.graced) events.push({ type: 'closeShave' });
        entry.shaving = false;
        entry.graced = false;
      }
    }
  };

  /** Collects every crate the launch's hitbox touches: one hull back each, grace period or not; never once sunk. */
  const checkCrates = () => {
    if (finalDistance !== undefined) return;
    const hitbox = launchBox(feel.launchHitboxInset);
    floating = floating.filter(({ x, riverY }) => {
      if (!overlap(hitbox, boxAround(x, riverY - scroll, CRATE_SIZE, CRATE_SIZE))) return true;
      hull = Math.min(START_HULL, hull + 1);
      events.push({ type: 'collect', hull });
      return false;
    });
    showCrates();
  };

  /** The share of full steering the launch keeps and the drag it feels: its own, or those of the slowing nuisance its hitbox overlaps. */
  const slowing = (): { steering: number; drag: number } => {
    const hitbox = launchBox(feel.launchHitboxInset);
    for (const obstacle of obstacles) {
      const { slow, hitboxInset } = OBSTACLE_TYPES[obstacle.type];
      // Nuisances never overlap, so the launch is inside one slowing nuisance at most.
      if (slow && overlap(hitbox, obstacleBox(obstacle, feel[hitboxInset]))) {
        return { steering: Math.max(0, Math.min(1, feel[slow.steering])), drag: feel[slow.drag] };
      }
    }
    return { steering: 1, drag: feel.drag };
  };

  /**
   * The nuisances' pull and shove on the launch, in px/s²: each whirlpool within
   * reach pulls it toward that one's centre, the closer the harder, and each
   * eddy it overlaps shoves it the way that one faces. Together never stronger
   * than the strongest one's full force, so stacked nuisances can't beat steering.
   */
  const nuisanceForce = (): Point => {
    const hitbox = launchBox(feel.launchHitboxInset);
    let x = 0;
    let y = 0;
    let most = 0;
    for (const obstacle of obstacles) {
      const { pull, shove, hitboxInset } = OBSTACLE_TYPES[obstacle.type];
      const box = obstacleBox(obstacle, feel[hitboxInset]);
      if (shove) {
        if (overlap(hitbox, box)) {
          const force = Math.max(0, feel[shove.force]);
          most = Math.max(most, force);
          x += Math.cos(obstacle.angle) * force;
        }
        continue;
      }
      if (!pull) continue;
      const gap = boxGap(hitbox, box);
      const share = gap <= 0 ? 1 : Math.max(0, 1 - gap / Math.max(0, feel[pull.reach]));
      const dx = obstacle.x - launch.x;
      const dy = obstacle.y - launch.y;
      const length = Math.hypot(dx, dy);
      if (share === 0 || length === 0) continue;
      const force = Math.max(0, feel[pull.force]);
      most = Math.max(most, force);
      x += (dx / length) * force * share;
      y += (dy / length) * force * share;
    }
    const total = Math.hypot(x, y);
    return total > most ? { x: (x * most) / total, y: (y * most) / total } : { x, y };
  };

  /**
   * Scroll speed in px/s at `distance` m: the difficulty curve's, scaled by the
   * warm-up, which brings the river up to speed from a standstill during the
   * opener's breather.
   */
  const speedAt = (distance: number) => {
    const warmup = feel.warmupDuration > 0 ? Math.min(1, elapsed / feel.warmupDuration) : 1;
    return difficultyAt(distance, feel).scrollSpeed * warmup;
  };

  /**
   * A step of the sinking beat: the scroll slows evenly to a stop over the beat,
   * from the curve's speed at the final `distance` in metres, and the obstacles
   * ride it; the launch, steering and hits are all done with.
   */
  const sinkStep = (distance: number) => {
    sinkSpeed ??= speedAt(distance);
    sinkElapsed += TICK;
    const beat = feel.sinkingBeatDuration;
    const slowing = beat > 0 ? Math.max(0, 1 - sinkElapsed / beat) : 0;
    scroll += sinkSpeed * slowing * TICK;
    spawnObstacles();
    moveObstacles();
  };

  return {
    get scroll() {
      return scroll;
    },
    get distance() {
      return finalDistance ?? scroll / PX_PER_METRE;
    },
    get sunk() {
      return finalDistance !== undefined;
    },
    launch,
    get hull() {
      return hull;
    },
    get obstacles() {
      return obstacles;
    },
    get crates() {
      return crates;
    },
    get events() {
      return events;
    },
    get zone() {
      return zones(Math.max(0, zoneIndex));
    },
    get zoneBlend() {
      return zoneIndex <= 0 ? 1 : Math.min(1, (scroll - zoneEnteredAt) / ZONE_BLEND_LENGTH);
    },
    get hitstopRemaining() {
      return hitstop;
    },
    get graceRemaining() {
      return grace;
    },
    step(keys = { x: 0, y: 0 }, touch) {
      events = [];
      // Hitstop: the whole run holds still, timers and all, until it runs out.
      if (hitstop > 0) {
        hitstop = countDown(hitstop);
        return;
      }
      if (finalDistance !== undefined) {
        sinkStep(finalDistance);
        return;
      }
      grace = countDown(grace);
      const { topSpeed, current, bankBounce } = feel;
      const { steering, drag } = slowing();
      const acceleration = feel.acceleration * steering;
      // Touch wins over keys.
      const steer = touch ? steerToward(touch) : keys;
      elapsed += TICK;
      scroll += speedAt(scroll / PX_PER_METRE) * TICK;
      // Diagonals steer no harder than straight.
      const push = Math.max(1, Math.hypot(steer.x, steer.y));
      const keep = 1 - Math.min(1, drag * TICK);
      // Nuisances pull and shove through the drift model, like steering, so drift carries what they did;
      // inside reeds their force weakens as much as steering, so it never beats it there either.
      const nuisance = nuisanceForce();
      launch.vx =
        (launch.vx + ((steer.x / push) * acceleration + nuisance.x * steering) * TICK) * keep;
      launch.vy =
        (launch.vy + ((steer.y / push) * acceleration + nuisance.y * steering) * TICK) * keep;
      const speed = Math.hypot(launch.vx, launch.vy);
      if (speed > topSpeed) {
        launch.vx *= topSpeed / speed;
        launch.vy *= topSpeed / speed;
      }
      launch.x += launch.vx * TICK;
      launch.y += (launch.vy - current) * TICK;
      const vxIn = launch.vx;
      [launch.x, launch.vx] = softWalls(launch.x, launch.vx, left, right, bankBounce);
      bumpCooldown = countDown(bumpCooldown);
      if (launch.vx !== vxIn && Math.abs(vxIn) >= BUMP_MIN_SPEED && bumpCooldown === 0) {
        events.push({ type: 'bump' });
        bumpCooldown = BUMP_COOLDOWN;
      }
      [launch.y, launch.vy] = softWalls(launch.y, launch.vy, bottom, top, bankBounce);
      spawnObstacles();
      moveObstacles();
      checkObstacles();
      checkCrates();
    },
    setViewHeight(height) {
      spawnLine = spawnLineFor(height);
      viewTop = height;
      // Obstacles a taller view would already show are dropped, and the next stretch starts at the new spawn line, so nothing pops in.
      planned = planned.filter(({ riverY }) => riverY - scroll >= spawnLine);
      plannedCrates = plannedCrates.filter(({ riverY }) => riverY - scroll >= spawnLine);
      nextStretch = Math.max(nextStretch, scroll + spawnLine);
      top = topFor(height);
      launch.y = Math.min(launch.y, top);
    },
    setTuning(tuning) {
      feel = { ...feel, ...tuning };
      bottom = bottomFor(feel.reachBottomMargin);
    },
  };
};
