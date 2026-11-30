// The run: one trip down the river (GLOSSARY.md). Stepped one fixed tick at a
// time by the scene: scrolls the river, counts distance and moves the launch
// inside the Reach.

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
}

/** Committed defaults; final values come from phone testing. */
export const DEFAULT_TUNING: Readonly<Tuning> = {
  scrollSpeed: 70,
  acceleration: 275,
  drag: 2.2,
  topSpeed: 120,
  current: 35,
  bankBounce: 0.3,
  dragGain: 1.2,
  fullSteerDistance: 20,
  reachBottomMargin: 32,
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

export interface Run {
  /** Total river scrolled since the start, in native px. */
  readonly scroll: number;
  /**
   * Distance (GLOSSARY.md) in metres, fractional: the scroll ÷ `PX_PER_METRE`.
   * Only the river's scroll counts, never the launch's own movement.
   */
  readonly distance: number;
  readonly launch: Launch;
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
}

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

export const createRun = ({ viewHeight = MIN_VIEW_HEIGHT, tuning = {} }: RunOptions = {}): Run => {
  let feel: Tuning = { ...DEFAULT_TUNING, ...tuning };
  // The Reach, as limits on the launch's centre.
  const left = BANK_WIDTH + LAUNCH_WIDTH / 2;
  const right = VIEW_WIDTH - BANK_WIDTH - LAUNCH_WIDTH / 2;
  const bottomFor = (margin: number) => margin + LAUNCH_HEIGHT / 2;
  let bottom = bottomFor(feel.reachBottomMargin);
  const topFor = (height: number) => height - REACH_TOP_MARGIN - LAUNCH_HEIGHT / 2;
  let top = topFor(viewHeight);
  let scroll = 0;
  const launch = { x: VIEW_WIDTH / 2, y: Math.round(viewHeight * START_HEIGHT), vx: 0, vy: 0 };
  /** Steers in proportion to how far the launch is from the drag's target, full at `fullSteerDistance`. */
  const steerToward = ({ launch: start, from, to }: Drag): Steer => {
    const { dragGain, fullSteerDistance } = feel;
    return {
      x: clampUnit((start.x + (to.x - from.x) * dragGain - launch.x) / fullSteerDistance),
      y: clampUnit((start.y + (to.y - from.y) * dragGain - launch.y) / fullSteerDistance),
    };
  };
  return {
    get scroll() {
      return scroll;
    },
    get distance() {
      return scroll / PX_PER_METRE;
    },
    launch,
    step(keys = { x: 0, y: 0 }, touch) {
      const { scrollSpeed, acceleration, drag, topSpeed, current, bankBounce } = feel;
      // Touch wins over keys.
      const steer = touch ? steerToward(touch) : keys;
      scroll += scrollSpeed * TICK;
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
      [launch.x, launch.vx] = softWalls(launch.x, launch.vx, left, right, bankBounce);
      [launch.y, launch.vy] = softWalls(launch.y, launch.vy, bottom, top, bankBounce);
    },
    setViewHeight(height) {
      top = topFor(height);
      launch.y = Math.min(launch.y, top);
    },
    setTuning(tuning) {
      feel = { ...feel, ...tuning };
      bottom = bottomFor(feel.reachBottomMargin);
    },
  };
};
