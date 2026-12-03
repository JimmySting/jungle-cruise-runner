// Seeded randomness for the core: the one PRNG the placement planner and the
// zone order draw from, so a run seed replays the same river.

/** Mulberry32: a small, fast 32-bit PRNG giving floats in [0, 1) from `seed`. */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};
