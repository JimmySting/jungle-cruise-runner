// The rock spawner: where each row's rock goes and how far up the next row is.
// Seeded, so the same seed lays out the same river. The run decides when rows
// are due and places them; the spawner only draws the numbers.

/** The range the spawner draws one row from, in native px. */
export interface RowLimits {
  /** Lowest and highest x for the rock's centre. */
  minX: number;
  maxX: number;
  /** Shortest and longest clear water between this row's rock and the next one's. */
  minGap: number;
  maxGap: number;
}

/** One row: a strip of river across the water holding exactly one rock. */
export interface Row {
  /** The rock's centre, from the view's left edge. */
  x: number;
  /** Clear water from this row's rock up to the next row's. */
  gap: number;
}

/** Lays out the river's rocks one row at a time; the run asks for a row each time one is due. */
export interface RockSpawner {
  /** Draws the next row inside `limits`. */
  next(limits: RowLimits): Row;
}

/** A fresh random seed, for a run that wasn't given one. */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** Mulberry32: a small, fast 32-bit PRNG giving floats in [0, 1). */
const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

/** A spawner drawing uniformly inside the limits, the same rows for the same seed. */
export const createRockSpawner = (seed: number): RockSpawner => {
  const random = mulberry32(seed);
  const between = (min: number, max: number) => min + random() * Math.max(0, max - min);
  return {
    next: ({ minX, maxX, minGap, maxGap }) => {
      // Always x then gap, so a row costs the same two draws whatever the limits.
      const x = between(minX, maxX);
      const gap = between(minGap, maxGap);
      return { x, gap };
    },
  };
};
