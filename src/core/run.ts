// The run: one trip down the river (GLOSSARY.md). Stepped one fixed tick at a
// time by the scene. For now it scrolls the river and counts distance; later
// tickets grow it.

/** Length of one fixed step, in seconds. */
export const TICK = 1 / 60;

/** Values that set the run's feel, tuned on phones. */
export interface Tuning {
  /** How fast the river moves past the screen, in native px per second. */
  scrollSpeed: number;
}

/** Committed defaults; final values come from phone testing. */
export const DEFAULT_TUNING: Readonly<Tuning> = {
  scrollSpeed: 70,
};

/** Native px of scroll per metre of distance. */
export const PX_PER_METRE = 8;

export interface Run {
  /** Total river scrolled since the start, in native px. */
  readonly scroll: number;
  /**
   * Distance (GLOSSARY.md) in metres, fractional: the scroll ÷ `PX_PER_METRE`.
   * Only the river's scroll counts, never the launch's own movement.
   */
  readonly distance: number;
  /** Advances the run by one `TICK`. */
  step(): void;
}

export const createRun = (tuning: Partial<Tuning> = {}): Run => {
  const { scrollSpeed } = { ...DEFAULT_TUNING, ...tuning };
  let scroll = 0;
  return {
    get scroll() {
      return scroll;
    },
    get distance() {
      return scroll / PX_PER_METRE;
    },
    step() {
      scroll += scrollSpeed * TICK;
    },
  };
};
