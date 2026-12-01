// The run: one trip down the river (GLOSSARY.md). Stepped one fixed tick at a
// time by the scene: scrolls the river, counts distance, moves the launch
// inside the Reach, spawns rocks and takes hull for hits.

import { createRockSpawner, randomSeed, type RockSpawner } from './rocks';
import { MIN_VIEW_HEIGHT, type Point, VIEW_WIDTH } from './view';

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

/** Hull at the start of every run. */
export const START_HULL = 3;

/** Values that set the run's feel, tuned on phones. */
export interface Tuning {
  /** How fast the river moves past the screen, in native px per second. */
  scrollSpeed: number;
  /** How fast full steering speeds the launch up, in px/s². */
  acceleration: number;
  /** Fraction of the launch's own velocity bled off per second. */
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
  /** Shortest clear water between one row's rock and the next, in px. */
  rockGapMin: number;
  /** Longest clear water between one row's rock and the next, in px. */
  rockGapMax: number;
  /** Seconds the warm-up takes to bring the scroll from 0 up to scroll speed. */
  warmupDuration: number;
  /** Distance, in metres, before the first rock may spawn. */
  warmupRockFreeDistance: number;
  /** Hitstop: seconds the whole run freezes on a hit. */
  hitstopDuration: number;
  /** Grace period: seconds after a hit's hitstop when no rock can hit the launch. */
  graceDuration: number;
  /** Knockback: the launch's own speed straight after a hit, away from the rock, in px/s. */
  knockbackSpeed: number;
  /** Sinking beat: seconds from the third hit to the incident report; the scroll slows to a stop over it. */
  sinkingBeatDuration: number;
  /** Input lockout: seconds after the incident report appears when Again is ignored. */
  reportLockout: number;
}

/** Committed defaults; final values come from phone testing. */
export const DEFAULT_TUNING: Readonly<Tuning> = {
  scrollSpeed: 100,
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
  rockGapMin: 40,
  rockGapMax: 110,
  warmupDuration: 1.5,
  warmupRockFreeDistance: 30,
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

/** A rock on the river: its centre and sprite size, in native px, `y` up from the view's bottom edge. */
export interface Rock {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Spent (GLOSSARY.md): it has hit the launch, and from then on is only scenery. */
  readonly spent: boolean;
}

/** What kind of hazard something was; picks its Cause on the incident report. */
export type HazardType = 'rock';

/** Something that happened during a step. */
export type RunEvent =
  /** A hazard's hitbox touched the launch's: one hull gone. `at` is the middle of the overlap. */
  | { readonly type: 'hit'; readonly at: Point; readonly hull: number }
  /** Close shave (GLOSSARY.md): sprites overlapped, hitboxes didn't. Once per rock per pass. */
  | { readonly type: 'closeShave' }
  /** The third hit, straight after its `hit` event: the run is sunk. `hazard` dealt it, so it is the Cause. */
  | { readonly type: 'sunk'; readonly hazard: HazardType }
  /** The launch met a bank at `BUMP_MIN_SPEED` or more. Harmless; it only bounces. */
  | { readonly type: 'bump' };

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
  /** Rocks on the river, lowest first once spawned; those fully below the view are gone. */
  readonly rocks: readonly Rock[];
  /** What happened during the last step. */
  readonly events: readonly RunEvent[];
  /** Seconds of hitstop left; while above 0 a step does nothing but count it down. */
  readonly hitstopRemaining: number;
  /** Seconds of grace period left; while above 0 no rock can hit the launch. */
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
  /** Lays out the rocks; a spawner with a fresh random seed if left out. */
  spawner?: RockSpawner;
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

/** A rock as the run keeps it: the rock it shows, plus what only the run needs. */
interface RiverRock {
  rock: { -readonly [K in keyof Rock]: Rock[K] };
  /** Where the rock sits on the river: the scroll at which its centre is on the view's bottom edge. */
  riverY: number;
  /** Whether the sprites overlap in a pass that hasn't hit yet; ending it so is a close shave. */
  shaving: boolean;
  /** Whether the hitboxes overlapped during the grace period this pass, which rules out a close shave. */
  graced: boolean;
}

/** The box around a rock's sprite, or its hitbox with the inset. */
const rockBox = ({ x, y, width, height }: Rock, inset = 0): Box =>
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
  spawner = createRockSpawner(randomSeed()),
}: RunOptions = {}): Run => {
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
  /** Rocks spawn this far up from the view's bottom edge: a rock's height above its top edge, out of sight. */
  const spawnLineFor = (height: number) => height + ROCK_SIZE;
  let spawnLine = spawnLineFor(viewHeight);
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
  const river: RiverRock[] = [];
  /** The rocks as the run shows them, in `river`'s order. */
  let rocks: Rock[] = [];
  /** River position of the next row's rock, once the rock-free warm-up is over. */
  let nextRow: number | undefined;
  const launch = { x: VIEW_WIDTH / 2, y: Math.round(viewHeight * START_HEIGHT), vx: 0, vy: 0 };
  /** Steers in proportion to how far the launch is from the drag's target, full at `fullSteerDistance`. */
  const steerToward = ({ launch: start, from, to }: Drag): Steer => {
    const { dragGain, fullSteerDistance } = feel;
    return {
      x: clampUnit((start.x + (to.x - from.x) * dragGain - launch.x) / fullSteerDistance),
      y: clampUnit((start.y + (to.y - from.y) * dragGain - launch.y) / fullSteerDistance),
    };
  };
  /** Adds every row whose rock has reached the spawn line. */
  const spawnRocks = () => {
    if (nextRow === undefined) {
      if (scroll / PX_PER_METRE < feel.warmupRockFreeDistance) return;
      nextRow = scroll + spawnLine;
    }
    const { rockHitboxInset, rockGapMin, rockGapMax } = feel;
    // Keeps the hitbox, not the whole sprite, on the water.
    const halfHitbox = ROCK_SIZE / 2 - rockHitboxInset;
    while (nextRow - scroll <= spawnLine) {
      const row = spawner.next({
        minX: BANK_WIDTH + halfHitbox,
        maxX: VIEW_WIDTH - BANK_WIDTH - halfHitbox,
        minGap: Math.max(0, rockGapMin),
        maxGap: Math.max(0, rockGapMin, rockGapMax),
      });
      river.push({
        rock: { x: row.x, y: nextRow - scroll, width: ROCK_SIZE, height: ROCK_SIZE, spent: false },
        riverY: nextRow,
        shaving: false,
        graced: false,
      });
      nextRow += ROCK_SIZE + row.gap;
    }
  };

  /** Moves the rocks with the river and drops those fully below the view. */
  const moveRocks = () => {
    for (const entry of river) entry.rock.y = entry.riverY - scroll;
    // Rows spawn bottom to top, so the rocks fully below the view are always the first ones.
    const kept = river.findIndex(({ rock }) => rock.y + rock.height / 2 >= 0);
    river.splice(0, kept === -1 ? river.length : kept);
    rocks = river.map(({ rock }) => rock);
  };

  /** Checks each live rock against the launch: a hit, a touch in grace, or a close shave. */
  const checkRocks = () => {
    const launchBox = (inset = 0) =>
      boxAround(launch.x, launch.y, LAUNCH_WIDTH, LAUNCH_HEIGHT, inset);
    const sprite = launchBox();
    const hitbox = launchBox(feel.launchHitboxInset);
    for (const entry of river) {
      const { rock } = entry;
      // Spent rocks are scenery: no hit, no close shave, nothing in the way.
      if (rock.spent) continue;
      const contact = overlap(hitbox, rockBox(rock, feel.rockHitboxInset));
      if (contact && grace > 0) {
        // Grace: the rock stays live, and hits if it's still there when grace ends.
        entry.graced = true;
      } else if (contact) {
        rock.spent = true;
        hitstop = feel.hitstopDuration;
        hull = Math.max(0, hull - 1);
        const at = { x: (contact.left + contact.right) / 2, y: (contact.bottom + contact.top) / 2 };
        events.push({ type: 'hit', at, hull });
        if (hull === 0) {
          // The third hit sinks the run: no knockback, no grace, and the distance is final.
          finalDistance = scroll / PX_PER_METRE;
          launch.vx = 0;
          launch.vy = 0;
          events.push({ type: 'sunk', hazard: 'rock' });
          return;
        }
        grace = feel.graceDuration;
        // Knockback: away from the rock's centre, straight down if the centres meet.
        const dx = launch.x - rock.x;
        const dy = launch.y - rock.y;
        const length = Math.hypot(dx, dy);
        launch.vx = length > 0 ? (dx / length) * feel.knockbackSpeed : 0;
        launch.vy = length > 0 ? (dy / length) * feel.knockbackSpeed : -feel.knockbackSpeed;
      } else if (overlap(sprite, rockBox(rock))) {
        entry.shaving = true;
      } else {
        // A pass that ends without a hit, and without a touch in grace, was a close shave; the next pass can be one again.
        if (entry.shaving && !entry.graced) events.push({ type: 'closeShave' });
        entry.shaving = false;
        entry.graced = false;
      }
    }
  };

  /**
   * A step of the sinking beat: the scroll slows evenly to a stop over the beat
   * and the rocks ride it; the launch, steering and hits are all done with.
   */
  const sinkStep = () => {
    const warmup = feel.warmupDuration > 0 ? Math.min(1, elapsed / feel.warmupDuration) : 1;
    sinkSpeed ??= feel.scrollSpeed * warmup;
    sinkElapsed += TICK;
    const beat = feel.sinkingBeatDuration;
    const slowing = beat > 0 ? Math.max(0, 1 - sinkElapsed / beat) : 0;
    scroll += sinkSpeed * slowing * TICK;
    spawnRocks();
    moveRocks();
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
    get rocks() {
      return rocks;
    },
    get events() {
      return events;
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
        sinkStep();
        return;
      }
      grace = countDown(grace);
      const { scrollSpeed, acceleration, drag, topSpeed, current, bankBounce } = feel;
      // Touch wins over keys.
      const steer = touch ? steerToward(touch) : keys;
      elapsed += TICK;
      // The warm-up (standing in for the breather) brings the river up to speed from a standstill.
      const warmup = feel.warmupDuration > 0 ? Math.min(1, elapsed / feel.warmupDuration) : 1;
      scroll += scrollSpeed * warmup * TICK;
      // Diagonals steer no harder than straight.
      const push = Math.max(1, Math.hypot(steer.x, steer.y));
      const keep = 1 - Math.min(1, drag * TICK);
      launch.vx = (launch.vx + (steer.x / push) * acceleration * TICK) * keep;
      launch.vy = (launch.vy + (steer.y / push) * acceleration * TICK) * keep;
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
      spawnRocks();
      moveRocks();
      checkRocks();
    },
    setViewHeight(height) {
      spawnLine = spawnLineFor(height);
      // Rows the taller view would have spawned already go to the new spawn line, so none appears inside the view.
      if (nextRow !== undefined) nextRow = Math.max(nextRow, scroll + spawnLine);
      top = topFor(height);
      launch.y = Math.min(launch.y, top);
    },
    setTuning(tuning) {
      feel = { ...feel, ...tuning };
      bottom = bottomFor(feel.reachBottomMargin);
    },
  };
};
