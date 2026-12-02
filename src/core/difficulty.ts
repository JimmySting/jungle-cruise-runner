// The difficulty curve (GLOSSARY.md): one global ramp, driven by distance.
// Three stages one after another, each a straight line up to its cap and flat
// after: scroll speed, then density, then mix. The run asks it for scroll speed
// each step; the planner asks it for density and mix each stretch.

import type { ObstacleType } from './planner';
import type { Tuning } from './run';

/** The curve's values at one distance. */
export interface Difficulty {
  /** Scroll speed, in native px per second. */
  readonly scrollSpeed: number;
  /** Density: obstacles per 100 m of river. */
  readonly density: number;
  /** Mix: each obstacle type's weight, relative to the others; 0 keeps it off the river. */
  readonly mix: Readonly<Record<ObstacleType, number>>;
}

/** The mix table: the tuning keys holding each obstacle type's unlock distance (m) and base weight. */
const MIX: Readonly<Record<ObstacleType, { unlock: keyof Tuning; weight: keyof Tuning }>> = {
  rock: { unlock: 'rockUnlock', weight: 'rockWeight' },
  snag: { unlock: 'snagUnlock', weight: 'snagWeight' },
  log: { unlock: 'logUnlock', weight: 'logWeight' },
  hippo: { unlock: 'hippoUnlock', weight: 'hippoWeight' },
  duck: { unlock: 'duckUnlock', weight: 'duckWeight' },
  croc: { unlock: 'crocUnlock', weight: 'crocWeight' },
  whirlpool: { unlock: 'whirlpoolUnlock', weight: 'whirlpoolWeight' },
  reeds: { unlock: 'reedsUnlock', weight: 'reedsWeight' },
  eddy: { unlock: 'eddyUnlock', weight: 'eddyWeight' },
};

/** How far `distance` is through a ramp of `length` m starting at `start` m, from 0 to 1; a 0 m ramp is done once reached. */
const progress = (distance: number, start: number, length: number): number =>
  length > 0 ? Math.min(1, Math.max(0, (distance - start) / length)) : distance >= start ? 1 : 0;

/**
 * The difficulty curve at `distance` m. Speed ramps over the first
 * `speedRamp` m, density over the next `densityRamp` m, the mix over the
 * `mixRamp` m after that. A type unlocked from the start (unlock 0) keeps its
 * base weight all run; any other type is out of the mix until its unlock
 * distance, then weighs its base weight times how far the mix ramp has got.
 */
export const difficultyAt = (distance: number, tuning: Tuning): Difficulty => {
  const { startSpeed, speedCap, speedRamp, startDensity, densityCap, densityRamp, mixRamp } =
    tuning;
  const lerp = (from: number, to: number, share: number) => from + (to - from) * share;
  const densityStart = Math.max(0, speedRamp);
  const mixStart = densityStart + Math.max(0, densityRamp);
  const mixShare = progress(distance, mixStart, mixRamp);
  const mix = Object.fromEntries(
    Object.entries(MIX).map(([type, { unlock, weight }]) => {
      const share = tuning[unlock] <= 0 ? 1 : distance >= tuning[unlock] ? mixShare : 0;
      return [type, Math.max(0, tuning[weight]) * share];
    }),
  ) as Record<ObstacleType, number>;
  return {
    scrollSpeed: lerp(startSpeed, speedCap, progress(distance, 0, speedRamp)),
    density: lerp(startDensity, densityCap, progress(distance, densityStart, densityRamp)),
    mix,
  };
};
