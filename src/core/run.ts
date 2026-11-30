// The run: one trip down the river (GLOSSARY.md). Stepped one fixed tick at a
// time by the scene. For now it only scrolls the river; later tickets grow it.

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

export interface Run {
  /** Total river scrolled since the start, in native px. Distance (GLOSSARY.md) will be this in metres. */
  readonly scroll: number;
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
    step() {
      scroll += scrollSpeed * TICK;
    },
  };
};
